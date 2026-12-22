package vn.edu.thptphanvanhon.backend.modules.timetable;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class TimetableIntegrationTest extends AbstractIntegrationTest {
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;

    private UserPrincipal principalOf(Long userId) {
        return UserPrincipal.create(users.findById(userId).orElseThrow());
    }

    private Long createUserWithGrant(String prefix, String roleId, String scopeType, String scopeId) {
        String uname = prefix + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        Long id = jdbc.queryForObject("""
                INSERT INTO users(username, email, password_hash, full_name, status)
                VALUES (?, ?, 'hash', ?, 'ACTIVE') RETURNING id
                """, Long.class, uname, uname + "@demo.example.test", "TKB " + prefix);
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, ?, ?, ?)",
                id, roleId, scopeType, scopeId);
        return id;
    }

    @Test
    void generatesTwelveClassTimetableEditsLocksHandlesConflictsApprovesPublishesAndScopesMe() throws Exception {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6);
        Long yearId = jdbc.queryForObject("INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2026-09-05','2027-05-31',false) RETURNING id",
                Long.class, "TKB-Y-" + tag);
        Long termId = jdbc.queryForObject("INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date,is_current) VALUES (?,'HK1',1,'2026-09-05','2027-01-15',false) RETURNING id",
                Long.class, yearId);

        Long giaoVuId = createUserWithGrant("gvu", "giao_vu", "GLOBAL", "*");
        Long phtCmId = createUserWithGrant("pht_cm", "pho_hieu_truong", "GLOBAL", "*");
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, 'pho_hieu_truong', 'DOMAIN', 'CHUYEN_MON')", phtCmId);
        Long phtNnId = createUserWithGrant("pht_nn", "pho_hieu_truong", "GLOBAL", "*");
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, 'pho_hieu_truong', 'DOMAIN', 'NE_NEP')", phtNnId);

        String[] subjects = {"TOAN", "VAN", "ANH", "SU", "THE_DUC", "QPAN", "HDTN_HN", "GD_DIA_PHUONG", "LY", "HOA", "SINH", "TIN_HOC", "CHUYEN_DE"};
        Map<String, List<Long>> pools = new LinkedHashMap<>();
        for (String sub : subjects) {
            List<Long> tList = new ArrayList<>();
            for (int i = 0; i < 4; i++) {
                tList.add(createUserWithGrant("gv_" + sub.toLowerCase(Locale.ROOT) + i, "gv_bomon", "SUBJECT", sub));
            }
            pools.put(sub, tList);
        }

        List<Long> classIds = new ArrayList<>();
        List<Long> roomIds = new ArrayList<>();
        for (int idx = 0; idx < 12; idx++) {
            int grade = 10 + idx / 4;
            String session = idx < 8 ? "MORNING" : "AFTERNOON";
            Long rId = jdbc.queryForObject("INSERT INTO rooms(code,name,type,capacity) VALUES (?,?, 'CLASSROOM', 45) RETURNING id",
                    Long.class, "R-" + tag + "-" + idx, "Phòng " + idx);
            roomIds.add(rId);
            Long homeroomId = pools.get(subjects[idx]).get(0);
            Long cId = jdbc.queryForObject("""
                    INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id,session,room_id,student_count)
                    VALUES (?,?,?,?,?,?,42) RETURNING id
                    """, Long.class, yearId, grade + "A" + (idx % 4 + 1), grade, homeroomId, session, rId);
            jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, 'gv_chunhiem', 'CLASS', ?)",
                    homeroomId, cId.toString());
            classIds.add(cId);

            for (String sub : subjects) {
                Long tId = "HDTN_HN".equals(sub) ? homeroomId : pools.get(sub).get(idx % 4);
                jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,?,?)",
                        yearId, termId, cId, sub, tId);
            }
        }

        Long stu1Id = createUserWithGrant("hs1", "student", "SELF", "self");
        Long stu2Id = createUserWithGrant("hs2", "student", "SELF", "self");
        jdbc.update("INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year) VALUES (?,'HS1-" + tag + "','2009-01-01','NAM',2024),(?,'HS2-" + tag + "','2009-01-01','NU',2024)",
                stu1Id, stu2Id);
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (?,?,?,'STUDYING'),(?,?,?,'STUDYING')",
                stu1Id, classIds.get(0), yearId, stu2Id, classIds.get(1), yearId);

        Long phId = createUserWithGrant("ph", "guardian", "GLOBAL", "*");
        Long gRowId = jdbc.queryForObject("INSERT INTO guardians(user_id,relationship) VALUES (?,'MOTHER') RETURNING id", Long.class, phId);
        jdbc.update("INSERT INTO guardian_student_links(guardian_id,student_id,status,relationship) VALUES (?,?,'VERIFIED','MOTHER')", gRowId, stu1Id);

        UserPrincipal pGiaoVu = principalOf(giaoVuId);
        UserPrincipal pPhtCm = principalOf(phtCmId);
        UserPrincipal pPhtNn = principalOf(phtNnId);
        UserPrincipal pStu1 = principalOf(stu1Id);
        UserPrincipal pPh = principalOf(phId);
        Long sampleTeacherId = pools.get("TOAN").get(0);
        UserPrincipal pTeacher = principalOf(sampleTeacherId);

        // 1. Refresh requirements & check config
        JsonNode refreshed = JSON.readTree(mvc.perform(post("/api/v1/timetable/requirements/refresh")
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + "}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(12 * 13, refreshed.size());

        // Reject invalid teacher in PUT /requirements with 400
        mvc.perform(put("/api/v1/timetable/requirements")
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"items\":[{\"classId\":" + classIds.get(0) + ",\"subjectId\":\"TOAN\",\"teacherId\":" + phtCmId + ",\"periodsPerWeek\":3,\"preferDouble\":true}]}"))
                .andExpect(status().isBadRequest());

        // 2. Generate 12-class timetable -> 201 Created, 348 entries, 0 HARD violations
        JsonNode genRes = JSON.readTree(mvc.perform(post("/api/v1/timetable/generate")
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"name\":\"TKB HK1 Bản 1\",\"seed\":2026}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("data");
        long v1Id = genRes.get("versionId").asLong();
        for (JsonNode v : genRes.get("violations")) {
            assertThat(v.get("severity").asText()).isNotEqualTo("HARD");
        }

        JsonNode v1Detail = JSON.readTree(mvc.perform(get("/api/v1/timetable/versions/{id}", v1Id).with(user(pGiaoVu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(12 * 29, v1Detail.get("entries").size());

        // Teacher cannot view DRAFT version
        mvc.perform(get("/api/v1/timetable/versions/{id}", v1Id).with(user(pTeacher)))
                .andExpect(status().isForbidden());

        // 3. Manual edit: find the one free slot of class 0 (MORNING has 30 slots, 29 occupied -> 1 free slot!)
        Set<String> usedClass0Slots = new HashSet<>();
        JsonNode movableEntry = null;
        JsonNode anotherEntryClass0 = null;
        for (JsonNode e : v1Detail.get("entries")) {
            if (e.get("classId").asLong() == classIds.get(0)) {
                usedClass0Slots.add(e.get("dayOfWeek").asInt() + ":" + e.get("periodNo").asInt());
                if ("LESSON".equals(e.get("kind").asText())) {
                    if (movableEntry == null && "QPAN".equals(e.get("subjectId").asText())) {
                        movableEntry = e;
                    } else if (anotherEntryClass0 == null) {
                        anotherEntryClass0 = e;
                    }
                }
            }
        }
        assertThat(movableEntry).isNotNull();
        assertThat(anotherEntryClass0).isNotNull();

        // Moving onto an occupied slot of the same class must return 409 immediately
        mvc.perform(put("/api/v1/timetable/versions/{vid}/entries/{eid}", v1Id, movableEntry.get("id").asLong())
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"dayOfWeek\":" + anotherEntryClass0.get("dayOfWeek").asInt()
                                + ",\"session\":\"MORNING\",\"periodNo\":" + anotherEntryClass0.get("periodNo").asInt()
                                + ",\"roomId\":" + roomIds.get(0) + ",\"isLocked\":true}"))
                .andExpect(status().isConflict());

        // Lock movableEntry in place (isLocked = true)
        int lockedDay = movableEntry.get("dayOfWeek").asInt();
        int lockedPeriod = movableEntry.get("periodNo").asInt();
        long lockedTeacherId = movableEntry.get("teacherId").asLong();
        JsonNode editRes = JSON.readTree(mvc.perform(put("/api/v1/timetable/versions/{vid}/entries/{eid}", v1Id, movableEntry.get("id").asLong())
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0,\"dayOfWeek\":" + lockedDay + ",\"session\":\"MORNING\",\"periodNo\":" + lockedPeriod
                                + ",\"roomId\":" + roomIds.get(0) + ",\"isLocked\":true}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(editRes.get("entry").get("isLocked").asBoolean()).isTrue();

        // 4. Regenerate v2 with baseVersionId = v1Id -> locked lesson stays in exact slot!
        JsonNode v2Gen = JSON.readTree(mvc.perform(post("/api/v1/timetable/generate")
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"name\":\"TKB HK1 Bản 2\",\"seed\":9999,\"baseVersionId\":" + v1Id + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("data");
        long v2Id = v2Gen.get("versionId").asLong();
        JsonNode v2Detail = JSON.readTree(mvc.perform(get("/api/v1/timetable/versions/{id}", v2Id)
                        .param("classId", classIds.get(0).toString()).with(user(pGiaoVu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        boolean foundPreservedLock = false;
        for (JsonNode e : v2Detail.get("entries")) {
            if ("QPAN".equals(e.get("subjectId").asText()) && e.get("dayOfWeek").asInt() == lockedDay
                    && e.get("periodNo").asInt() == lockedPeriod && e.get("isLocked").asBoolean()) {
                foundPreservedLock = true;
            }
        }
        assertThat(foundPreservedLock).isTrue();

        // 5. Mark lockedTeacherId busy on (lockedDay, MORNING, lockedPeriod) and regenerate v3 from v1 -> reports LOCKED_TEACHER_OVERLAP_OR_BUSY!
        mvc.perform(put("/api/v1/timetable/unavailability/{tid}", lockedTeacherId)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"slots\":[{\"dayOfWeek\":" + lockedDay + ",\"session\":\"MORNING\",\"periodNo\":" + lockedPeriod + ",\"reason\":\"Họp Sở\"}]}"))
                .andExpect(status().isOk());

        JsonNode v3Gen = JSON.readTree(mvc.perform(post("/api/v1/timetable/generate")
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"name\":\"TKB HK1 Bản 3\",\"seed\":777,\"baseVersionId\":" + v1Id + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("data");
        List<String> v3Keys = new ArrayList<>();
        v3Gen.get("violations").forEach(v -> v3Keys.add(v.get("constraintKey").asText()));
        assertThat(v3Keys).contains("LOCKED_TEACHER_OVERLAP_OR_BUSY");

        // 6. Submit -> PHT NE_NEP rejected (403) -> PHT CHUYEN_MON approves -> GiaoVu publishes v2
        JsonNode submitted = JSON.readTree(mvc.perform(post("/api/v1/timetable/versions/{id}/submit", v2Id)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals("SUBMITTED", submitted.get("status").asText());

        mvc.perform(post("/api/v1/timetable/versions/{id}/approve", v2Id)
                        .with(user(pPhtNn)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":" + submitted.get("version").asLong() + "}"))
                .andExpect(status().isForbidden());

        JsonNode approved = JSON.readTree(mvc.perform(post("/api/v1/timetable/versions/{id}/approve", v2Id)
                        .with(user(pPhtCm)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":" + submitted.get("version").asLong() + "}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals("APPROVED", approved.get("status").asText());

        JsonNode published = JSON.readTree(mvc.perform(post("/api/v1/timetable/versions/{id}/publish", v2Id)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":" + approved.get("version").asLong() + "}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals("PUBLISHED", published.get("status").asText());

        // 7. /me for Student, Guardian (verified vs unverified child), and Teacher
        JsonNode meStu = JSON.readTree(mvc.perform(get("/api/v1/timetable/me")
                        .param("termId", termId.toString()).with(user(pStu1)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(29, meStu.get("entries").size());

        JsonNode mePh = JSON.readTree(mvc.perform(get("/api/v1/timetable/me")
                        .param("termId", termId.toString()).param("studentId", stu1Id.toString()).with(user(pPh)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertEquals(29, mePh.get("entries").size());

        // Guardian asking for unlinked stu2 -> 403!
        mvc.perform(get("/api/v1/timetable/me")
                        .param("termId", termId.toString()).param("studentId", stu2Id.toString()).with(user(pPh)))
                .andExpect(status().isForbidden());

        JsonNode meTeacher = JSON.readTree(mvc.perform(get("/api/v1/timetable/me")
                        .param("termId", termId.toString()).with(user(pTeacher)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        assertThat(meTeacher.get("entries").size()).isGreaterThan(0);
        for (JsonNode e : meTeacher.get("entries")) {
            assertEquals(sampleTeacherId, e.get("teacherId").asLong());
        }

        // 8. Vòng 2 ca biên Thời khóa biểu & Phân công giảng dạy:
        // (a) Không cho gửi duyệt phiên bản v3 đang có vi phạm HARD (LOCKED_TEACHER_OVERLAP_OR_BUSY) -> 409 TIMETABLE_HAS_HARD_VIOLATIONS
        long v3Id = v3Gen.get("versionId").asLong();
        mvc.perform(post("/api/v1/timetable/versions/{id}/submit", v3Id)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0}"))
                .andExpect(status().isConflict());

        // (b) Chặn xóa phân công giảng dạy đang có tiết trong thời khóa biểu -> 409 ASSIGNMENT_IN_USE
        Long usedAssignmentId = jdbc.queryForObject(
                "SELECT id FROM teaching_assignments WHERE class_id = ? AND subject_id = 'TOAN' AND term_id = ?",
                Long.class, classIds.get(0), termId);
        mvc.perform(delete("/api/v1/teaching-assignments/{id}", usedAssignmentId)
                        .with(user(pGiaoVu)).with(csrf()))
                .andExpect(status().isConflict());

        // (c) Khóa 2 tiết xung đột (2 lớp cùng khóa tiết của 2 GV ở cùng ô, sau đó đổi phân công về chung 1 GV) rồi xếp lại -> ghi nhận LOCKED_TEACHER_OVERLAP_OR_BUSY, không nổ 500
        JsonNode v1Class1Detail = JSON.readTree(mvc.perform(get("/api/v1/timetable/versions/{id}", v1Id)
                        .param("classId", classIds.get(1).toString()).with(user(pGiaoVu)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("data");
        JsonNode class1SameSlotEntry = null;
        for (JsonNode e : v1Class1Detail.get("entries")) {
            if ("LESSON".equals(e.get("kind").asText())
                    && e.get("dayOfWeek").asInt() == lockedDay
                    && e.get("periodNo").asInt() == lockedPeriod) {
                class1SameSlotEntry = e;
                break;
            }
        }
        assertThat(class1SameSlotEntry).isNotNull();
        long v1CurVer = JSON.readTree(mvc.perform(get("/api/v1/timetable/versions/{id}", v1Id).with(user(pGiaoVu)))
                .andReturn().getResponse().getContentAsString()).get("data").get("version").get("version").asLong();
        mvc.perform(put("/api/v1/timetable/versions/{vid}/entries/{eid}", v1Id, class1SameSlotEntry.get("id").asLong())
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":" + v1CurVer + ",\"dayOfWeek\":" + lockedDay
                                + ",\"session\":\"MORNING\",\"periodNo\":" + lockedPeriod
                                + ",\"roomId\":" + roomIds.get(1) + ",\"isLocked\":true}"))
                .andExpect(status().isOk());
        String class1LockedSubject = class1SameSlotEntry.get("subjectId").asText();
        jdbc.update("UPDATE teaching_assignments SET teacher_id = ? WHERE class_id = ? AND subject_id = ? AND term_id = ?",
                lockedTeacherId, classIds.get(1), class1LockedSubject, termId);
        // Xóa lịch bận cũ để kiểm tra riêng xung đột 2 tiết khóa cùng 1 giáo viên
        mvc.perform(put("/api/v1/timetable/unavailability/{tid}", lockedTeacherId)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"slots\":[]}"))
                .andExpect(status().isOk());
        JsonNode v4ConflictLock = JSON.readTree(mvc.perform(post("/api/v1/timetable/generate")
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"name\":\"TKB HK1 Bản 4 Khóa Xung Đột\",\"seed\":404,\"baseVersionId\":" + v1Id + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("data");
        List<String> v4Keys = new ArrayList<>();
        v4ConflictLock.get("violations").forEach(v -> v4Keys.add(v.get("constraintKey").asText()));
        assertThat(v4Keys).contains("LOCKED_TEACHER_OVERLAP_OR_BUSY");

        // (d) Giáo viên bận cả tuần (tất cả 30 tiết sáng) -> bộ giải hoàn tất không treo/500, báo vi phạm cứng WEEKLY_PERIODS và chặn gửi duyệt
        List<String> allMorningSlots = new ArrayList<>();
        for (int d = 1; d <= 6; d++) {
            for (int p = 1; p <= 5; p++) {
                allMorningSlots.add("{\"dayOfWeek\":" + d + ",\"session\":\"MORNING\",\"periodNo\":" + p + ",\"reason\":\"Nghỉ phép tuần\"}");
            }
        }
        mvc.perform(put("/api/v1/timetable/unavailability/{tid}", sampleTeacherId)
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"slots\":[" + String.join(",", allMorningSlots) + "]}"))
                .andExpect(status().isOk());
        JsonNode v5BusyAllWeek = JSON.readTree(mvc.perform(post("/api/v1/timetable/generate")
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + termId + ",\"name\":\"TKB HK1 Bản 5 GV Bận Cả Tuần\",\"seed\":505}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("data");
        List<String> v5Keys = new ArrayList<>();
        v5BusyAllWeek.get("violations").forEach(v -> v5Keys.add(v.get("constraintKey").asText()));
        assertThat(v5Keys).contains("WEEKLY_PERIODS");
        mvc.perform(post("/api/v1/timetable/versions/{id}/submit", v5BusyAllWeek.get("versionId").asLong())
                        .with(user(pGiaoVu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":0}"))
                .andExpect(status().isConflict());

        // (e) Xóa phiên bản nháp: GV bị chặn (403), không được xóa bản PUBLISHED (409), Giáo vụ xóa bản DRAFT thành công (200 -> 404)
        long v5Id = v5BusyAllWeek.get("versionId").asLong();
        mvc.perform(delete("/api/v1/timetable/versions/{id}", v5Id)
                        .with(user(pTeacher)).with(csrf()))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/v1/timetable/versions/{id}", v2Id)
                        .with(user(pGiaoVu)).with(csrf()))
                .andExpect(status().isConflict());
        mvc.perform(delete("/api/v1/timetable/versions/{id}", v5Id)
                        .with(user(pGiaoVu)).with(csrf()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/timetable/versions/{id}", v5Id)
                        .with(user(pGiaoVu)))
                .andExpect(status().isNotFound());
    }
}
