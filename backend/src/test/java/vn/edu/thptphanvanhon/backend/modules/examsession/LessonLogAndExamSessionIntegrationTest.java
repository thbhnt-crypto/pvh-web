package vn.edu.thptphanvanhon.backend.modules.examsession;

import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
@SpringBootTest(properties = "app.portal.news-sync.enabled=false")
@AutoConfigureMockMvc
@Transactional
class LessonLogAndExamSessionIntegrationTest extends AbstractIntegrationTest {
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;

    private UserPrincipal principalOf(Long userId) {
        return UserPrincipal.create(users.findById(userId).orElseThrow());
    }

    private Long createUserWithGrant(String prefix, String fullName, String roleId, String scopeType, String scopeId) {
        String uname = prefix + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        Long id = jdbc.queryForObject("""
                INSERT INTO users(username, email, password_hash, full_name, code, status)
                VALUES (?, ?, 'hash', ?, ?, 'ACTIVE') RETURNING id
                """, Long.class, uname, uname + "@demo.example.test", fullName, uname.toUpperCase());
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, ?, ?, ?)",
                id, roleId, scopeType, scopeId);
        return id;
    }

    private Long createAcademicTeacher(String prefix, String fullName, String deptId, String subjectId) {
        Long id = createUserWithGrant(prefix, fullName, "gv_bomon", "SUBJECT", subjectId);
        String code = "M8T-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
        jdbc.update("""
                INSERT INTO staff_profiles(user_id, staff_code, position, department_id, main_subject_id)
                VALUES (?, ?, 'GIAO_VIEN', ?, ?)
                """, id, code, deptId, subjectId);
        return id;
    }

    private Long createStudent(String prefix, String fullName, String code, Long classId, Long yearId) {
        Long id = createUserWithGrant(prefix, fullName, "student", "SELF", "self");
        String[] parts = fullName.trim().split("\\s+");
        String first = parts[parts.length - 1];
        String last = parts[0];
        String mid = parts.length > 2 ? String.join(" ", Arrays.copyOfRange(parts, 1, parts.length - 1)) : "";
        jdbc.update("""
                INSERT INTO students(id, student_code, date_of_birth, gender, enrollment_year, first_name, middle_name, last_name)
                VALUES (?, ?, '2010-05-15', 'NAM', 2026, ?, ?, ?)
                """, id, code, first, mid, last);
        jdbc.update("INSERT INTO enrollments(student_id, class_id, academic_year_id, status) VALUES (?, ?, ?, 'STUDYING')",
                id, classId, yearId);
        return id;
    }

    @Test
    void lessonLogEndToEndWorkflowPeriodVsSessionAbsenceSubstituteMakeupAndUnlock() throws Exception {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        Long yearId = jdbc.queryForObject(
                "INSERT INTO academic_years(name, start_date, end_date, is_current) VALUES (?, '2026-09-05', '2027-05-31', false) RETURNING id",
                Long.class, "M8-LL-Y-" + tag);
        Long termId = jdbc.queryForObject(
                "INSERT INTO terms(academic_year_id, name, term_number, start_date, end_date, is_current) VALUES (?, 'HK1', 1, '2026-09-05', '2027-01-15', false) RETURNING id",
                Long.class, yearId);

        Long giaoVuId = createUserWithGrant("m8_gvu", "Giáo vụ M8", "giao_vu", "GLOBAL", "*");
        Long gvToanId = createAcademicTeacher("m8_toan1", "Nguyễn Văn Toán", "TO_TOAN", "TOAN");
        Long gvSubToanId = createAcademicTeacher("m8_toan2", "Trần Thị Thay", "TO_TOAN", "TOAN");
        Long gvVanId = createAcademicTeacher("m8_van1", "Lê Thị Văn", "TO_VAN", "VAN");

        Long room1 = jdbc.queryForObject(
                "INSERT INTO rooms(code, name, type, capacity) VALUES (?, 'Phòng M8-1', 'CLASSROOM', 45) RETURNING id",
                Long.class, "M8R1-" + tag);
        Long room2 = jdbc.queryForObject(
                "INSERT INTO rooms(code, name, type, capacity) VALUES (?, 'Phòng M8-2', 'CLASSROOM', 45) RETURNING id",
                Long.class, "M8R2-" + tag);

        Long class1 = jdbc.queryForObject(
                "INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, session, room_id, student_count) VALUES (?, '10A1', 10, ?, 'MORNING', ?, 3) RETURNING id",
                Long.class, yearId, gvToanId, room1);
        Long class2 = jdbc.queryForObject(
                "INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, session, room_id, student_count) VALUES (?, '10A2', 10, ?, 'MORNING', ?, 1) RETURNING id",
                Long.class, yearId, gvVanId, room2);
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, 'gv_chunhiem', 'CLASS', ?)",
                gvToanId, class1.toString());

        Long stuA = createStudent("m8_sa", "Nguyễn Văn An", "M8A-" + tag, class1, yearId);
        Long stuB = createStudent("m8_sb", "Trần Thị Bình", "M8B-" + tag, class1, yearId);
        Long stuC = createStudent("m8_sc", "Lê Văn Cường", "M8C-" + tag, class1, yearId);
        createStudent("m8_sd", "Phạm Minh Dũng", "M8D-" + tag, class2, yearId);

        jdbc.update("INSERT INTO teaching_assignments(academic_year_id, term_id, class_id, subject_id, teacher_id) VALUES (?,?,?,'TOAN',?),(?,?,?,'VAN',?),(?,?,?,'HDTN_HN',?),(?,?,?,'VAN',?)",
                yearId, termId, class1, gvToanId,
                yearId, termId, class1, gvVanId,
                yearId, termId, class1, gvToanId,
                yearId, termId, class2, gvVanId);

        // Published timetable for HK1:
        // Mon Morning: 10A1 P1 TOAN (gvToan), 10A1 P2 VAN (gvVan), 10A1 P3 SALUTE/HDTN_HN (gvToan); 10A2 P1 VAN (gvVan)
        Long tkbVerId = jdbc.queryForObject("""
                INSERT INTO timetable_versions(term_id, name, status, generator_seed, approved_by, published_at)
                VALUES (?, ?, 'PUBLISHED', 2026, ?, CURRENT_TIMESTAMP) RETURNING id
                """, Long.class, termId, "M8-TKB-" + tag, giaoVuId);
        jdbc.update("""
                INSERT INTO timetable_entries(version_id, class_id, day_of_week, session, period_no, subject_id, teacher_id, room_id, kind)
                VALUES (?, ?, 1, 'MORNING', 1, 'TOAN', ?, ?, 'LESSON'),
                       (?, ?, 1, 'MORNING', 2, 'VAN', ?, ?, 'LESSON'),
                       (?, ?, 1, 'MORNING', 3, 'HDTN_HN', ?, ?, 'SALUTE'),
                       (?, ?, 1, 'MORNING', 4, 'TOAN', ?, ?, 'LESSON'),
                       (?, ?, 1, 'MORNING', 4, 'VAN', ?, ?, 'LESSON')
                """,
                tkbVerId, class1, gvToanId, room1,
                tkbVerId, class1, gvVanId, room1,
                tkbVerId, class1, gvToanId, room1,
                tkbVerId, class1, gvToanId, room1,
                tkbVerId, class2, gvVanId, room2);

        UserPrincipal pGvu = principalOf(giaoVuId);
        UserPrincipal pToan = principalOf(gvToanId);
        UserPrincipal pSubToan = principalOf(gvSubToanId);
        UserPrincipal pVan = principalOf(gvVanId);

        // 1. Weeks & PPCT suggestions (Condition 6)
        JsonNode weeks = JSON.readTree(mvc.perform(get("/api/v1/lesson-logs/weeks")
                        .param("termId", termId.toString()).with(user(pToan)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(weeks.size()).isGreaterThanOrEqualTo(13);
        assertThat(weeks.get(0).get("startDate").asText()).isEqualTo("2026-09-05");
        assertThat(weeks.get(1).get("startDate").asText()).isEqualTo("2026-09-07");

        JsonNode ppct = JSON.readTree(mvc.perform(get("/api/v1/lesson-logs/ppct")
                        .param("subjectId", "TOAN").param("gradeLevel", "10").param("termId", termId.toString())
                        .with(user(pToan)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(ppct.size()).isGreaterThanOrEqualTo(18);
        assertThat(ppct.get(0).get("lessonTitle").asText()).contains("minh họa — cần tổ chuyên môn cập nhật PPCT");

        // 2. Auto-materialize Week 2 (Mon 2026-09-07) & check SALUTE HĐTN title + idempotency
        JsonNode reg1 = JSON.readTree(mvc.perform(get("/api/v1/lesson-logs/classes/{c}", class1)
                        .param("termId", termId.toString()).param("weekNumber", "2").with(user(pToan)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(reg1.get("entries").size()).isEqualTo(4);

        // Calling a second time must be idempotent with identical count (Condition 5 unique constraint)
        JsonNode reg2 = JSON.readTree(mvc.perform(get("/api/v1/lesson-logs/classes/{c}", class1)
                        .param("termId", termId.toString()).param("weekNumber", "2").with(user(pGvu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(reg2.get("entries").size()).isEqualTo(4);

        Long p1Id = null, p2Id = null, p3Id = null, p4Id = null;
        for (JsonNode e : reg1.get("entries")) {
            int pNo = e.get("periodNo").asInt();
            if (pNo == 1) p1Id = e.get("id").asLong();
            if (pNo == 2) p2Id = e.get("id").asLong();
            if (pNo == 3) {
                p3Id = e.get("id").asLong();
                assertThat(e.get("suggestedTitle").asText()).contains("HĐTN");
            }
            if (pNo == 4) p4Id = e.get("id").asLong();
        }
        assertThat(p1Id).isNotNull();
        assertThat(p2Id).isNotNull();
        assertThat(p3Id).isNotNull();
        assertThat(p4Id).isNotNull();

        // 3. Strict permission: another teacher & even giao_vu cannot record/sign gvToan's slot
        String recordPayload = """
                {
                  "ppctNumber": 1,
                  "lessonTitle": "Bài 1: Mệnh đề toán học",
                  "comment": "Lớp chú ý nghe giảng",
                  "rating": "A",
                  "sign": true,
                  "absentStudents": []
                }
                """;
        mvc.perform(put("/api/v1/lesson-logs/entries/{id}", p1Id)
                        .with(user(pSubToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(recordPayload))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/lesson-logs/entries/{id}", p1Id)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(recordPayload))
                .andExpect(status().isForbidden());

        // 4. CONDITION 1: Vắng tiết ≠ nghỉ buổi (Điều 12.2.b TT22) & không ghi đè điểm danh buổi đã có
        // Pre-create manual session attendance where stuC is manually marked PRESENT
        Long attSessId = jdbc.queryForObject("""
                INSERT INTO attendance_sessions(class_id, session_date, session_type, is_locked)
                VALUES (?, DATE '2026-09-07', 'MORNING', FALSE) RETURNING id
                """, Long.class, class1);
        jdbc.update("""
                INSERT INTO attendance_records(session_id, student_id, status, reason)
                VALUES (?, ?, 'PRESENT', 'GVCN điểm danh đầu buổi')
                """, attSessId, stuC);

        // Record Period 1 (1/1 recorded period so far): stuA EXCUSED, stuB UNEXCUSED, stuC EXCUSED
        String p1Body = """
                {
                  "ppctNumber": 1,
                  "lessonTitle": "Bài 1: Mệnh đề",
                  "comment": "Tốt",
                  "rating": "A",
                  "sign": true,
                  "absentStudents": [
                    {"studentId": %d, "absenceType": "EXCUSED", "note": "Khám y tế tiết 1"},
                    {"studentId": %d, "absenceType": "UNEXCUSED", "note": "Vắng không phép"},
                    {"studentId": %d, "absenceType": "EXCUSED", "note": "Xin ra ngoài tiết 1"}
                  ]
                }
                """.formatted(stuA, stuB, stuC);
        JsonNode p1Saved = JSON.readTree(mvc.perform(put("/api/v1/lesson-logs/entries/{id}", p1Id)
                        .with(user(pToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(p1Body))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(p1Saved.get("status").asText()).isEqualTo("SIGNED");
        assertThat(p1Saved.get("statusLabel").asText()).isNotBlank();
        assertThat(p1Saved.get("absentCount").asInt()).isEqualTo(3);

        // After Period 1 (1/1 recorded): stuA & stuB synced, stuC MUST stay PRESENT (manual record NOT overwritten!)
        assertThat(jdbc.queryForObject(
                "SELECT status FROM attendance_records WHERE session_id = ? AND student_id = ?", String.class, attSessId, stuA))
                .isEqualTo("EXCUSED_ABSENCE");
        assertThat(jdbc.queryForObject(
                "SELECT status FROM attendance_records WHERE session_id = ? AND student_id = ?", String.class, attSessId, stuB))
                .isEqualTo("UNEXCUSED_ABSENCE");
        assertThat(jdbc.queryForObject(
                "SELECT status FROM attendance_records WHERE session_id = ? AND student_id = ?", String.class, attSessId, stuC))
                .isEqualTo("PRESENT");

        // Record Period 2 (same Monday Morning): ONLY stuB is absent -> stuA is PRESENT in Period 2!
        String p2Body = """
                {
                  "ppctNumber": 1,
                  "lessonTitle": "Bài 1: Truyện thần thoại",
                  "comment": "Tích cực phát biểu",
                  "rating": "A",
                  "sign": true,
                  "absentStudents": [
                    {"studentId": %d, "absenceType": "UNEXCUSED", "note": "Tiếp tục vắng tiết 2"}
                  ]
                }
                """.formatted(stuB);
        mvc.perform(put("/api/v1/lesson-logs/entries/{id}", p2Id)
                        .with(user(pVan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(p2Body))
                .andExpect(status().isOk());

        // Verify Condition 1: stuA missed only 1 of 2 recorded periods -> MUST have 0 session absence in attendance_records!
        Integer stuACnt = jdbc.queryForObject(
                "SELECT COUNT(*) FROM attendance_records WHERE session_id = ? AND student_id = ?", Integer.class, attSessId, stuA);
        assertThat(stuACnt).isEqualTo(0);
        // stuB missed ALL 2/2 recorded periods -> stays UNEXCUSED_ABSENCE!
        assertThat(jdbc.queryForObject(
                "SELECT status FROM attendance_records WHERE session_id = ? AND student_id = ?", String.class, attSessId, stuB))
                .isEqualTo("UNEXCUSED_ABSENCE");
        // Period absence record for stuA in Period 1 is STILL preserved in lesson_log_absences!
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM lesson_log_absences WHERE lesson_log_id = ? AND student_id = ?", Integer.class, p1Id, stuA))
                .isEqualTo(1);

        // 5. Substitute conflict & valid substitute + Makeup conflict & valid makeup
        // Cannot substitute an already-signed period (p1Id) -> 409 LESSON_ALREADY_SIGNED
        mvc.perform(put("/api/v1/lesson-logs/entries/{id}/substitute", p1Id)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"actualTeacherId\":" + gvSubToanId + ",\"deliveryType\":\"SUBSTITUTE\",\"reason\":\"Dạy thay\"}"))
                .andExpect(status().isConflict());

        // gvVan already teaches 10A2 Mon Morning P4 -> 409 SUBSTITUTE_TEACHER_CONFLICT on PENDING p4Id
        mvc.perform(put("/api/v1/lesson-logs/entries/{id}/substitute", p4Id)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"actualTeacherId\":" + gvVanId + ",\"deliveryType\":\"SUBSTITUTE\",\"reason\":\"Dạy thay\"}"))
                .andExpect(status().isConflict());

        // gvSubToan is free Mon Morning P4 -> 200 OK
        JsonNode subRes = JSON.readTree(mvc.perform(put("/api/v1/lesson-logs/entries/{id}/substitute", p4Id)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"actualTeacherId\":" + gvSubToanId + ",\"deliveryType\":\"SUBSTITUTE\",\"reason\":\"GV đi công tác\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(subRes.get("deliveryType").asText()).isEqualTo("SUBSTITUTE");
        assertThat(subRes.get("deliveryTypeLabel").asText()).isNotBlank();
        assertThat(subRes.get("actualTeacherId").asLong()).isEqualTo(gvSubToanId);

        // Makeup on occupied slot -> 409; makeup on free Period 5 -> 201 Created
        mvc.perform(post("/api/v1/lesson-logs/makeup")
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"classId\":" + class1 + ",\"lessonDate\":\"2026-09-07\",\"session\":\"MORNING\",\"periodNo\":1,\"subjectId\":\"TOAN\",\"actualTeacherId\":" + gvSubToanId + ",\"roomId\":" + room1 + ",\"reason\":\"Dạy bù\"}"))
                .andExpect(status().isConflict());
        JsonNode makeupRes = JSON.readTree(mvc.perform(post("/api/v1/lesson-logs/makeup")
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"classId\":" + class1 + ",\"lessonDate\":\"2026-09-07\",\"session\":\"MORNING\",\"periodNo\":5,\"subjectId\":\"TOAN\",\"actualTeacherId\":" + gvSubToanId + ",\"roomId\":" + room1 + ",\"reason\":\"Dạy bù tiết nghỉ\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(makeupRes.get("deliveryType").asText()).isEqualTo("MAKEUP");

        // 6. Teaching schedule, week approval locking, unlock request & review, and stats
        JsonNode sched = JSON.readTree(mvc.perform(get("/api/v1/lesson-logs/teaching-schedule")
                        .param("termId", termId.toString()).param("weekNumber", "2").with(user(pSubToan)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(sched.size()).isEqualTo(2); // 1 substitute (p4) + 1 makeup (p5)

        JsonNode appr = JSON.readTree(mvc.perform(post("/api/v1/lesson-logs/week-approvals/approve")
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"weekNumber\":2,\"classId\":" + class1 + ",\"note\":\"Đạt\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(appr.get("status").asText()).isEqualTo("APPROVED");
        assertThat(appr.get("statusLabel").asText()).isNotBlank();

        // Editing locked week -> 409 WEEK_APPROVED_LOCKED
        mvc.perform(put("/api/v1/lesson-logs/entries/{id}", p4Id)
                        .with(user(pSubToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(recordPayload))
                .andExpect(status().isConflict());

        // Request unlock -> status UNLOCK_REQUESTED -> approve -> week reopens to OPEN
        JsonNode unlockReq = JSON.readTree(mvc.perform(post("/api/v1/lesson-logs/unlock-requests")
                        .with(user(pSubToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"weekNumber\":2,\"classId\":" + class1 + ",\"entryId\":" + p4Id + ",\"reason\":\"Bổ sung nhận xét\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("data");
        Long reqId = unlockReq.get("id").asLong();

        JsonNode lockedWithReq = JSON.readTree(mvc.perform(get("/api/v1/lesson-logs/classes/{c}", class1)
                        .param("termId", termId.toString()).param("weekNumber", "2").with(user(pToan)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(lockedWithReq.get("approval").get("status").asText()).isEqualTo("UNLOCK_REQUESTED");

        mvc.perform(post("/api/v1/lesson-logs/unlock-requests/{id}/review", reqId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"APPROVED\",\"reviewNote\":\"Đồng ý mở khóa\"}"))
                .andExpect(status().isOk());

        // Now gvSubToan can edit & sign p4 again
        mvc.perform(put("/api/v1/lesson-logs/entries/{id}", p4Id)
                        .with(user(pSubToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(recordPayload))
                .andExpect(status().isOk());

        JsonNode stats = JSON.readTree(mvc.perform(get("/api/v1/lesson-logs/stats")
                        .param("termId", termId.toString()).param("weekNumber", "2").with(user(pGvu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(stats.get("totalSubstitutePeriods").asInt()).isEqualTo(1);
        assertThat(stats.get("totalMakeupPeriods").asInt()).isEqualTo(1);
    }

    @Test
    void examSessionAutoRoomSeatingAllGradeProctorsScoreOverwriteMakeupAndExcel() throws Exception {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        Long yearId = jdbc.queryForObject(
                "INSERT INTO academic_years(name, start_date, end_date, is_current) VALUES (?, '2026-09-05', '2027-05-31', false) RETURNING id",
                Long.class, "M8-EX-Y-" + tag);
        Long termId = jdbc.queryForObject(
                "INSERT INTO terms(academic_year_id, name, term_number, start_date, end_date, is_current) VALUES (?, 'HK1', 1, '2026-09-05', '2027-01-15', false) RETURNING id",
                Long.class, yearId);

        Long giaoVuId = createUserWithGrant("m8e_gvu", "Giáo vụ Kỳ thi", "giao_vu", "GLOBAL", "*");

        // 8 teachers across 4 distinct subjects
        Long gvToan11Only = createAcademicTeacher("m8e_t11", "Nguyễn Toán Khối 11", "TO_TOAN", "TOAN");
        Long gvToan10 = createAcademicTeacher("m8e_t10", "Trần Toán Khối 10", "TO_TOAN", "TOAN");
        Long gvVan1 = createAcademicTeacher("m8e_v1", "Lê Ngữ Văn 1", "TO_VAN", "VAN");
        Long gvVan2 = createAcademicTeacher("m8e_v2", "Phạm Ngữ Văn 2", "TO_VAN", "VAN");
        Long gvAnh1BusyTkb = createAcademicTeacher("m8e_a1", "Võ Tiếng Anh TKB", "TO_NGOAI_NGU", "ANH");
        Long gvAnh2 = createAcademicTeacher("m8e_a2", "Đặng Tiếng Anh 2", "TO_NGOAI_NGU", "ANH");
        Long gvLy1 = createAcademicTeacher("m8e_l1", "Bùi Vật Lí 1", "TO_LY_CONG_NGHE", "LY");
        Long gvLy2 = createAcademicTeacher("m8e_l2", "Đỗ Vật Lí 2", "TO_LY_CONG_NGHE", "LY");
        Long gvHoa1 = createAcademicTeacher("m8e_h1", "Hồ Hóa Học 1", "TO_HOA_SINH", "HOA");
        Long gvSu1 = createAcademicTeacher("m8e_s1", "Mai Lịch Sử 1", "TO_SU_DIA_KTPL", "SU");

        // 4 physical classrooms
        List<Long> roomIds = new ArrayList<>();
        for (int i = 1; i <= 4; i++) {
            roomIds.add(jdbc.queryForObject(
                    "INSERT INTO rooms(code, name, type, capacity) VALUES (?, ?, 'CLASSROOM', 45) RETURNING id",
                    Long.class, "M8EXR" + i + "-" + tag, "Phòng thi EX-" + i));
        }

        // 2 Grade 10 classes (15 + 15 = 30 students -> MUST split into 2 rooms: 24 + 6, mixed classes!)
        // + 1 Grade 11 class (10 students)
        Long cls10A1 = jdbc.queryForObject(
                "INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, session, room_id, student_count) VALUES (?, '10A1', 10, ?, 'MORNING', ?, 15) RETURNING id",
                Long.class, yearId, gvToan10, roomIds.get(0));
        Long cls10A2 = jdbc.queryForObject(
                "INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, session, room_id, student_count) VALUES (?, '10A2', 10, ?, 'MORNING', ?, 15) RETURNING id",
                Long.class, yearId, gvVan1, roomIds.get(1));
        Long cls11A1 = jdbc.queryForObject(
                "INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, session, room_id, student_count) VALUES (?, '11A1', 11, ?, 'MORNING', ?, 10) RETURNING id",
                Long.class, yearId, gvToan11Only, roomIds.get(2));

        String[] namesA1 = {"An", "Cường", "Dũng", "Hà", "Hùng", "Khang", "Linh", "Minh", "Nam", "Phúc", "Quân", "Thảo", "Trí", "Vy", "Yến"};
        String[] namesA2 = {"Anh", "Bảo", "Chi", "Đạt", "Hải", "Hân", "Hương", "Lan", "Long", "Mai", "Ngân", "Nhi", "Phong", "Tâm", "Trang"};
        List<Long> g10Students = new ArrayList<>();
        for (int i = 0; i < 15; i++) {
            g10Students.add(createStudent("m8e_10a1_" + i, "Nguyễn Văn " + namesA1[i], "M8E1-" + tag + "-" + i, cls10A1, yearId));
            g10Students.add(createStudent("m8e_10a2_" + i, "Trần Thị " + namesA2[i], "M8E2-" + tag + "-" + i, cls10A2, yearId));
        }
        for (int i = 0; i < 10; i++) {
            createStudent("m8e_11a1_" + i, "Lê Văn " + namesA1[i], "M8E3-" + tag + "-" + i, cls11A1, yearId);
        }

        // Teaching assignments: NOTE gvToan11Only teaches TOAN ONLY in Grade 11 (NOT Grade 10!)
        jdbc.update("""
                INSERT INTO teaching_assignments(academic_year_id, term_id, class_id, subject_id, teacher_id)
                VALUES (?,?,?,'TOAN',?),(?,?,?,'TOAN',?),(?,?,?,'TOAN',?),
                       (?,?,?,'VAN',?),(?,?,?,'VAN',?),(?,?,?,'VAN',?),
                       (?,?,?,'ANH',?),(?,?,?,'ANH',?),
                       (?,?,?,'LY',?),(?,?,?,'LY',?),
                       (?,?,?,'HOA',?),(?,?,?,'SU',?)
                """,
                yearId, termId, cls10A1, gvToan10,
                yearId, termId, cls10A2, gvToan10,
                yearId, termId, cls11A1, gvToan11Only,
                yearId, termId, cls10A1, gvVan1,
                yearId, termId, cls10A2, gvVan2,
                yearId, termId, cls11A1, gvVan1,
                yearId, termId, cls10A1, gvAnh1BusyTkb,
                yearId, termId, cls10A2, gvAnh2,
                yearId, termId, cls10A1, gvLy1,
                yearId, termId, cls11A1, gvLy2,
                yearId, termId, cls10A1, gvHoa1,
                yearId, termId, cls10A1, gvSu1);

        // PUBLISHED TKB: gvAnh1BusyTkb teaches Monday Morning Period 1 (07:00-07:45) -> overlaps 2026-11-02 07:30-09:00!
        Long tkbVerId = jdbc.queryForObject("""
                INSERT INTO timetable_versions(term_id, name, status, generator_seed, approved_by, published_at)
                VALUES (?, ?, 'PUBLISHED', 2026, ?, CURRENT_TIMESTAMP) RETURNING id
                """, Long.class, termId, "M8EX-TKB-" + tag, giaoVuId);
        jdbc.update("""
                INSERT INTO timetable_entries(version_id, class_id, day_of_week, session, period_no, subject_id, teacher_id, room_id, kind)
                VALUES (?, ?, 1, 'MORNING', 1, 'ANH', ?, ?, 'LESSON')
                """, tkbVerId, cls10A1, gvAnh1BusyTkb, roomIds.get(0));

        UserPrincipal pGvu = principalOf(giaoVuId);
        UserPrincipal pStu1 = principalOf(g10Students.getFirst());

        // 1. Create Exam Session & Slots (+ verify SCHEDULE_CONFLICT)
        JsonNode sess = JSON.readTree(mvc.perform(post("/api/v1/exam-sessions")
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Kiểm tra GK1 Test %s",
                                  "examType": "GK",
                                  "academicYearId": %d,
                                  "termId": %d,
                                  "startDate": "2026-11-02",
                                  "endDate": "2026-11-05",
                                  "maxStudentsPerRoom": 24
                                }
                                """.formatted(tag, yearId, termId)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("data");
        Long examId = sess.get("id").asLong();
        assertThat(sess.get("examType").asText()).isEqualTo("MIDTERM");
        assertThat(sess.get("examTypeLabel").asText()).isNotBlank();

        JsonNode toanSlot = JSON.readTree(mvc.perform(post("/api/v1/exam-sessions/{id}/slots", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"gradeLevel":10,"subjectId":"TOAN","examDate":"2026-11-02","shift":"MORNING_1","startTime":"07:30","endTime":"09:00","durationMinutes":90}
                                """))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("data");
        Long toanSlotId = toanSlot.get("id").asLong();

        // Overlapping Grade 10 slot on 2026-11-02 08:00-09:00 -> 409 SCHEDULE_CONFLICT
        mvc.perform(post("/api/v1/exam-sessions/{id}/slots", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"gradeLevel":10,"subjectId":"ANH","examDate":"2026-11-02","shift":"MORNING_1","startTime":"08:00","endTime":"09:00","durationMinutes":60}
                                """))
                .andExpect(status().isConflict());

        // Non-overlapping Grade 10 VAN on 2026-11-03 MORNING_1
        mvc.perform(post("/api/v1/exam-sessions/{id}/slots", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"gradeLevel":10,"subjectId":"VAN","examDate":"2026-11-03","shift":"MORNING_1","startTime":"07:30","endTime":"09:00","durationMinutes":90}
                                """))
                .andExpect(status().isCreated());

        // 2. Auto-assign rooms (<= 24/room, mixed classes, Vietnamese alphabetical SBD, 4x6 seatCode)
        JsonNode arrange = JSON.readTree(mvc.perform(post("/api/v1/exam-sessions/{id}/rooms/auto-assign", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"maxStudentsPerRoom\":24,\"mixClasses\":true}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(arrange.get("totalRooms").asInt()).isEqualTo(4); // 2 rooms TOAN + 2 rooms VAN

        JsonNode toanRooms = JSON.readTree(mvc.perform(get("/api/v1/exam-sessions/{id}/rooms", examId)
                        .param("slotId", toanSlotId.toString()).with(user(pGvu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(toanRooms.size()).isEqualTo(2);
        JsonNode room1 = toanRooms.get(0);
        JsonNode room2 = toanRooms.get(1);
        assertThat(room1.get("studentCount").asInt()).isEqualTo(24);
        assertThat(room2.get("studentCount").asInt()).isEqualTo(6);
        assertThat(room1.get("classBreakdown").size()).isEqualTo(2); // Mixed 10A1 + 10A2!
        assertThat(room1.get("candidates").get(0).get("sbd").asText()).isEqualTo("100001");
        assertThat(room1.get("candidates").get(0).get("seatCode").asText()).isEqualTo("D1-B1");

        // Seat swap + capacity-exceeded move check
        Long r1Id = room1.get("examRoomId").asLong();
        Long r2Id = room2.get("examRoomId").asLong();
        Long c1 = room1.get("candidates").get(0).get("candidateId").asLong();
        Long c2 = room1.get("candidates").get(1).get("candidateId").asLong();
        Long cFromR2 = room2.get("candidates").get(0).get("candidateId").asLong();

        mvc.perform(post("/api/v1/exam-sessions/{id}/seating/swap", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roomId\":" + r1Id + ",\"firstCandidateId\":" + c1 + ",\"secondCandidateId\":" + c2 + "}"))
                .andExpect(status().isOk());
        // Moving candidate from Room 2 into FULL Room 1 (24/24) -> 409 ROOM_CAPACITY_EXCEEDED
        mvc.perform(post("/api/v1/exam-sessions/{id}/seating/move", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"candidateId\":" + cFromR2 + ",\"fromRoomId\":" + r2Id + ",\"targetRoomId\":" + r1Id + "}"))
                .andExpect(status().isConflict());

        // 3. CONDITION 2: Proctor auto-assign + manual conflict tests
        JsonNode invig = JSON.readTree(mvc.perform(post("/api/v1/exam-sessions/{id}/invigilations/auto-assign", examId)
                        .with(user(pGvu)).with(csrf()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(invig.get("assignedSlotCount").asInt()).isEqualTo(8); // 4 rooms * 2 proctors
        assertThat(invig.get("maxLoad").asInt() - invig.get("minLoad").asInt()).isLessThanOrEqualTo(1);

        // Verify TOAN rooms never contain gvToan10 OR gvToan11Only (all-grade rule!) OR gvAnh1BusyTkb (TKB rule!)
        for (JsonNode a : invig.get("assignments")) {
            Long p1 = a.get("proctor1Id").asLong();
            Long p2 = a.get("proctor2Id").asLong();
            assertThat(p1).isNotEqualTo(p2);
            if ("TOAN".equals(a.get("subjectId").asText())) {
                assertThat(List.of(p1, p2)).doesNotContain(gvToan10, gvToan11Only, gvAnh1BusyTkb);
            }
            if ("VAN".equals(a.get("subjectId").asText())) {
                assertThat(List.of(p1, p2)).doesNotContain(gvVan1, gvVan2);
            }
        }

        // Manual proctor violations -> 409 PROCTOR_CONFLICT:
        // (a) gvToan11Only teaches TOAN in Grade 11 ONLY -> STILL forbidden to proctor Grade 10 TOAN!
        mvc.perform(put("/api/v1/exam-sessions/{id}/invigilations/{roomId}", examId, r1Id)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"proctor1Id\":" + gvToan11Only + ",\"proctor2Id\":" + gvHoa1 + "}"))
                .andExpect(status().isConflict());
        // (b) 2 proctors teaching the SAME subject (gvLy1 + gvLy2) in the same room -> 409 PROCTOR_CONFLICT!
        mvc.perform(put("/api/v1/exam-sessions/{id}/invigilations/{roomId}", examId, r1Id)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"proctor1Id\":" + gvLy1 + ",\"proctor2Id\":" + gvLy2 + "}"))
                .andExpect(status().isConflict());
        // (c) gvAnh1BusyTkb has TKB overlap Mon Morning P1 -> 409 PROCTOR_CONFLICT!
        mvc.perform(put("/api/v1/exam-sessions/{id}/invigilations/{roomId}", examId, r1Id)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"proctor1Id\":" + gvAnh1BusyTkb + ",\"proctor2Id\":" + gvHoa1 + "}"))
                .andExpect(status().isConflict());

        // 4. CONDITION 3: Score sync -> overwrite confirmation -> makeup attempt=2 -> gradebook lock
        JsonNode cand0 = room1.get("candidates").get(0);
        JsonNode cand1 = room1.get("candidates").get(1);
        JsonNode cand2 = room1.get("candidates").get(2);
        Long stu0 = cand0.get("studentId").asLong();
        Long stu1 = cand1.get("studentId").asLong();
        Long stu2 = cand2.get("studentId").asLong();
        Long cls0 = cand0.get("classId").asLong();

        // First sync: stu0 = 8.5, stu1 = EXCUSED, stu2 = UNEXCUSED
        String sync1 = """
                {
                  "slotId": %d,
                  "examRoomId": %d,
                  "subjectId": "TOAN",
                  "items": [
                    {"candidateId": %d, "studentId": %d, "score": 8.5, "absenceType": "NONE"},
                    {"candidateId": %d, "studentId": %d, "score": null, "absenceType": "EXCUSED", "absenceReason": "Ốm có đơn"},
                    {"candidateId": %d, "studentId": %d, "score": null, "absenceType": "UNEXCUSED", "absenceReason": "Bỏ thi"}
                  ]
                }
                """.formatted(toanSlotId, r1Id,
                cand0.get("candidateId").asLong(), stu0,
                cand1.get("candidateId").asLong(), stu1,
                cand2.get("candidateId").asLong(), stu2);
        JsonNode sync1Res = JSON.readTree(mvc.perform(post("/api/v1/exam-sessions/{id}/scores/sync-gradebook", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(sync1))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(sync1Res.get("syncedCount").asInt()).isEqualTo(3);
        assertThat(sync1Res.get("makeupMarkedCount").asInt()).isEqualTo(1);
        assertThat(sync1Res.get("requiresOverwriteConfirmation").asBoolean()).isFalse();

        // Sync DIFFERENT score for stu0 (9.0 vs 8.5) with overwrite=false -> returns conflicts WITHOUT overwriting!
        String diffPayload = """
                {
                  "slotId": %d,
                  "examRoomId": %d,
                  "subjectId": "TOAN",
                  "overwrite": false,
                  "items": [
                    {"candidateId": %d, "studentId": %d, "score": 9.0, "absenceType": "NONE"}
                  ]
                }
                """.formatted(toanSlotId, r1Id, cand0.get("candidateId").asLong(), stu0);
        JsonNode diffRes = JSON.readTree(mvc.perform(post("/api/v1/exam-sessions/{id}/scores/sync-gradebook", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(diffPayload))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(diffRes.get("requiresOverwriteConfirmation").asBoolean()).isTrue();
        assertThat(diffRes.get("conflicts").size()).isEqualTo(1);
        assertThat(diffRes.get("syncedCount").asInt()).isEqualTo(0);

        BigDecimal stu0ScoreBeforeOverwrite = jdbc.queryForObject("""
                SELECT sc.value FROM scores sc JOIN assessments a ON a.id = sc.assessment_id
                WHERE a.class_id = ? AND a.term_id = ? AND a.subject_id = 'TOAN'
                  AND a.assessment_type = 'MIDTERM' AND sc.student_id = ? AND sc.attempt = 1
                """, BigDecimal.class, cls0, termId, stu0);
        assertThat(stu0ScoreBeforeOverwrite).isEqualByComparingTo("8.5");

        // Confirm overwrite=true -> updates gradebook score to 9.0
        JsonNode overwriteRes = JSON.readTree(mvc.perform(post("/api/v1/exam-sessions/{id}/scores/sync-gradebook", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(diffPayload.replace("\"overwrite\": false", "\"overwrite\": true")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(overwriteRes.get("syncedCount").asInt()).isEqualTo(1);
        assertThat(overwriteRes.get("conflicts").size()).isEqualTo(0);

        BigDecimal stu0ScoreAfterOverwrite = jdbc.queryForObject("""
                SELECT sc.value FROM scores sc JOIN assessments a ON a.id = sc.assessment_id
                WHERE a.class_id = ? AND a.term_id = ? AND a.subject_id = 'TOAN'
                  AND a.assessment_type = 'MIDTERM' AND sc.student_id = ? AND sc.attempt = 1
                """, BigDecimal.class, cls0, termId, stu0);
        assertThat(stu0ScoreAfterOverwrite).isEqualByComparingTo("9.0");

        // Makeup attempt=2: stu2 (UNEXCUSED on L1) -> 409 MAKEUP_NOT_ELIGIBLE; stu1 (EXCUSED on L1) -> 200 OK attempt=2
        mvc.perform(post("/api/v1/exam-sessions/{id}/scores/sync-gradebook", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"slotId":%d,"subjectId":"TOAN","makeupAttempt":true,"items":[{"candidateId":%d,"studentId":%d,"score":7.0,"absenceType":"NONE"}]}
                                """.formatted(toanSlotId, cand2.get("candidateId").asLong(), stu2)))
                .andExpect(status().isConflict());

        mvc.perform(post("/api/v1/exam-sessions/{id}/scores/sync-gradebook", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"slotId":%d,"subjectId":"TOAN","makeupAttempt":true,"items":[{"candidateId":%d,"studentId":%d,"score":7.5,"absenceType":"NONE"}]}
                                """.formatted(toanSlotId, cand1.get("candidateId").asLong(), stu1)))
                .andExpect(status().isOk());

        BigDecimal stu1MakeupScore = jdbc.queryForObject("""
                SELECT sc.value FROM scores sc JOIN assessments a ON a.id = sc.assessment_id
                WHERE a.class_id = ? AND a.term_id = ? AND a.subject_id = 'TOAN'
                  AND a.assessment_type = 'MIDTERM' AND sc.student_id = ? AND sc.attempt = 2
                """, BigDecimal.class, cand1.get("classId").asLong(), termId, stu1);
        assertThat(stu1MakeupScore).isEqualByComparingTo("7.5");

        // 5. Excel exports + Score Template -> Preview -> Confirm round-trip
        MvcResult roomXlsx = mvc.perform(get("/api/v1/exam-sessions/{id}/rooms/export", examId).with(user(pGvu)))
                .andExpect(status().isOk()).andExpect(content().contentType(XLSX_MIME)).andReturn();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(roomXlsx.getResponse().getContentAsByteArray()))) {
            assertThat(wb.getSheet("Tong hop phong thi")).isNotNull();
            assertThat(wb.getNumberOfSheets()).isGreaterThanOrEqualTo(5);
        }

        MvcResult procXlsx = mvc.perform(get("/api/v1/exam-sessions/{id}/invigilations/export", examId).with(user(pGvu)))
                .andExpect(status().isOk()).andExpect(content().contentType(XLSX_MIME)).andReturn();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(procXlsx.getResponse().getContentAsByteArray()))) {
            assertThat(wb.getSheet("Phan cong coi thi")).isNotNull();
            assertThat(wb.getSheet("Thong ke so ca GV")).isNotNull();
        }

        MvcResult tplXlsx = mvc.perform(get("/api/v1/exam-sessions/{id}/scores/template", examId)
                        .param("examRoomId", r2Id.toString()).with(user(pGvu)))
                .andExpect(status().isOk()).andExpect(content().contentType(XLSX_MIME)).andReturn();
        byte[] modifiedBytes;
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(tplXlsx.getResponse().getContentAsByteArray()));
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sh = wb.getSheetAt(0);
            Row firstDataRow = sh.getRow(6);
            firstDataRow.getCell(5).setCellValue(8.0);
            firstDataRow.getCell(6).setCellValue("NONE");
            wb.write(out);
            modifiedBytes = out.toByteArray();
        }
        MockMultipartFile upload = new MockMultipartFile("file", "scores.xlsx", XLSX_MIME, modifiedBytes);
        JsonNode preview = JSON.readTree(mvc.perform(multipart("/api/v1/exam-sessions/{id}/scores/import/preview", examId)
                        .file(upload).param("examRoomId", r2Id.toString()).with(user(pGvu)).with(csrf()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(preview.get("valid").asBoolean()).isTrue();
        String previewToken = preview.get("previewToken").asText();

        JsonNode confirm = JSON.readTree(mvc.perform(multipart("/api/v1/exam-sessions/{id}/scores/import/confirm", examId)
                        .file(upload).param("examRoomId", r2Id.toString()).param("previewToken", previewToken)
                        .with(user(pGvu)).with(csrf()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(confirm.get("syncedCount").asInt()).isGreaterThanOrEqualTo(1);

        // Lock gradebook -> 409 GRADEBOOK_LOCKED
        jdbc.update("UPDATE gradebooks SET status = 'LOCKED' WHERE class_id = ? AND term_id = ? AND subject_id = 'TOAN'",
                cls0, termId);
        mvc.perform(post("/api/v1/exam-sessions/{id}/scores/sync-gradebook", examId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(diffPayload))
                .andExpect(status().isConflict());

        // 6. Publish + Personal endpoints (Teacher invigilations & Student exam card + RBAC)
        mvc.perform(post("/api/v1/exam-sessions/{id}/publish", examId).with(user(pGvu)).with(csrf()))
                .andExpect(status().isOk());

        Long assignedTeacherId = invig.get("assignments").get(0).get("proctor1Id").asLong();
        JsonNode myDuties = JSON.readTree(mvc.perform(get("/api/v1/exam-sessions/me/invigilations")
                        .param("examId", examId.toString()).with(user(principalOf(assignedTeacherId))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(myDuties.get("totalShifts").asInt()).isGreaterThanOrEqualTo(1);
        assertThat(myDuties.get("duties").get(0).get("roleInRoomLabel").asText()).isNotBlank();

        JsonNode card = JSON.readTree(mvc.perform(get("/api/v1/exam-sessions/me/student-card")
                        .param("examId", examId.toString()).with(user(pStu1)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(card.get("sbd").asText()).startsWith("1000");
        assertThat(card.get("items").size()).isEqualTo(2);

        // Student cannot view another student's exam card -> 403
        mvc.perform(get("/api/v1/exam-sessions/me/student-card")
                        .param("examId", examId.toString())
                        .param("studentId", g10Students.get(1).toString())
                        .with(user(pStu1)))
                .andExpect(status().isForbidden());
    }
}
