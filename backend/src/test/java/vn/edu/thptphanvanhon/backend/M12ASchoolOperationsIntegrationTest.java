package vn.edu.thptphanvanhon.backend;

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
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.nio.charset.StandardCharsets;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
@SpringBootTest(properties = {
        "app.portal.news-sync.enabled=false",
        "GEMINI_API_KEY=",
        "LLM_ALLOW_PERSONAL_CONTEXT=false"
})
@AutoConfigureMockMvc
@Transactional
class M12ASchoolOperationsIntegrationTest extends AbstractIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired ObjectMapper mapper;

    private UserPrincipal principalOf(Long userId) {
        return UserPrincipal.create(users.findById(userId).orElseThrow());
    }

    private Long createUserWithRole(String prefix, String roleId, String scopeType, String scopeId, String fullName) {
        String uname = prefix + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        Long id = jdbc.queryForObject("""
                INSERT INTO users(username, email, password_hash, full_name, code, phone, status)
                VALUES (?, ?, 'hash', ?, ?, '0003888001', 'ACTIVE') RETURNING id
                """, Long.class, uname, uname + "@demo.example.test", fullName, uname.toUpperCase());
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, ?, ?, ?)",
                id, roleId, scopeType, scopeId);
        return id;
    }

    private Long createStudent(String prefix, String stuCode, String fullName) {
        Long id = createUserWithRole(prefix, "student", "SELF", "*", fullName);
        jdbc.update("""
                INSERT INTO students(id, student_code, gender, date_of_birth, enrollment_year, status)
                VALUES (?, ?, 'FEMALE', DATE '2010-04-12', 2025, 'STUDYING')
                """, id, stuCode);
        return id;
    }

    private void linkVerifiedGuardian(Long guardianUserId, Long studentId) {
        Long gid = jdbc.queryForObject("""
                INSERT INTO guardians(user_id, relationship, occupation, address)
                VALUES (?, 'MOTHER', 'Kỹ sư', 'Xã Bà Điểm, TP.HCM') RETURNING id
                """, Long.class, guardianUserId);
        jdbc.update("""
                INSERT INTO guardian_student_links(guardian_id, student_id, relationship, status)
                VALUES (?, ?, 'MOTHER', 'VERIFIED')
                """, gid, studentId);
    }

    private record BaseFixture(
            String tag,
            Long yearId,
            Long term1Id,
            Long class1Id,
            Long class2Id,
            Long room1Id,
            Long room2Id,
            Long htId,
            Long phtId,
            Long giaovuId,
            Long vanphongId,
            Long giamthiId,
            Long toTruongId,
            Long gv1Id,
            Long gv2Id,
            Long gvBusyId,
            Long gvcn1Id,
            Long gvcn2Id,
            Long stu1Id,
            Long stu2Id,
            Long ph1Id,
            Long phOtherId
    ) {}

    private BaseFixture setupFixture() {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        jdbc.update("UPDATE academic_years SET is_current = false WHERE is_current = true");
        jdbc.update("UPDATE terms SET is_current = false WHERE is_current = true");

        Long yearId = jdbc.queryForObject(
                "INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2026-09-05','2027-05-31',true) RETURNING id",
                Long.class, "M12A-2026-2027-" + tag);
        Long term1Id = jdbc.queryForObject(
                "INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date,is_current) VALUES (?,'Học kỳ 1',1,'2026-09-05','2027-01-15',true) RETURNING id",
                Long.class, yearId);

        Long htId = createUserWithRole("m12a_ht", "hieu_truong", "GLOBAL", "*", "Hiệu trưởng M12A");
        Long phtId = createUserWithRole("m12a_pht", "pho_hieu_truong", "GLOBAL", "*", "Phó Hiệu trưởng M12A");
        Long giaovuId = createUserWithRole("m12a_gvu", "giao_vu", "GLOBAL", "*", "Giáo vụ M12A");
        Long vanphongId = createUserWithRole("m12a_vp", "van_phong", "GLOBAL", "*", "Văn phòng M12A");
        Long giamthiId = createUserWithRole("m12a_gt", "giam_thi", "GLOBAL", "*", "Giám thị M12A");
        Long toTruongId = createUserWithRole("m12a_tt", "to_truong", "DEPARTMENT", "TO_TOAN", "Tổ trưởng Toán M12A");
        Long gv1Id = createUserWithRole("m12a_gv1", "gv_bomon", "GLOBAL", "*", "GV Toán Xin Nghỉ");
        Long gv2Id = createUserWithRole("m12a_gv2", "gv_bomon", "GLOBAL", "*", "GV Toán Dạy Thay");
        Long gvBusyId = createUserWithRole("m12a_gvbusy", "gv_bomon", "GLOBAL", "*", "GV Toán Đang Bận");
        Long gvcn1Id = createUserWithRole("m12a_gvcn1", "gv_chunhiem", "GLOBAL", "*", "GVCN Lớp 1 M12A");
        Long gvcn2Id = createUserWithRole("m12a_gvcn2", "gv_chunhiem", "GLOBAL", "*", "GVCN Lớp 2 M12A");

        for (Long tid : List.of(toTruongId, gv1Id, gv2Id, gvBusyId)) {
            jdbc.update("""
                    INSERT INTO staff_profiles(user_id, staff_code, department_id, main_subject_id, position)
                    VALUES (?, ?, 'TO_TOAN', 'TOAN', 'GIAO_VIEN')
                    ON CONFLICT (user_id) DO NOTHING
                    """, tid, "M12A-CB-" + tid);
        }
        jdbc.update("""
                INSERT INTO department_members(department_id, user_id, role_in_dept)
                VALUES ('TO_TOAN', ?, 'HEAD')
                ON CONFLICT (department_id, user_id) DO NOTHING
                """, toTruongId);

        Long room1Id = jdbc.queryForObject(
                "INSERT INTO rooms(code, name, type, capacity) VALUES (?, 'Phòng M12A 1', 'CLASSROOM', 45) RETURNING id",
                Long.class, "M12A-R1-" + tag);
        Long room2Id = jdbc.queryForObject(
                "INSERT INTO rooms(code, name, type, capacity) VALUES (?, 'Phòng M12A 2', 'CLASSROOM', 45) RETURNING id",
                Long.class, "M12A-R2-" + tag);

        Long class1Id = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, room_number, room_id, session, student_count)
                VALUES (?, ?, 11, ?, ?, ?, 'MORNING', 1) RETURNING id
                """, Long.class, yearId, "11M12A-" + tag, gvcn1Id, "M12R1-" + tag, room1Id);
        Long class2Id = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, room_number, room_id, session, student_count)
                VALUES (?, ?, 11, ?, ?, ?, 'MORNING', 1) RETURNING id
                """, Long.class, yearId, "11M12B-" + tag, gvcn2Id, "M12R2-" + tag, room2Id);

        Long stu1Id = createStudent("m12a_stu1", "M12A-HS-01-" + tag, "Lê Minh Thư");
        Long stu2Id = createStudent("m12a_stu2", "M12A-HS-02-" + tag, "Phạm Gia Bảo");
        jdbc.update("INSERT INTO enrollments(student_id, class_id, academic_year_id, status) VALUES (?, ?, ?, 'STUDYING')",
                stu1Id, class1Id, yearId);
        jdbc.update("INSERT INTO enrollments(student_id, class_id, academic_year_id, status) VALUES (?, ?, ?, 'STUDYING')",
                stu2Id, class2Id, yearId);

        Long ph1Id = createUserWithRole("m12a_ph1", "guardian", "SELF", "*", "Phụ huynh Minh Thư");
        linkVerifiedGuardian(ph1Id, stu1Id);
        Long phOtherId = createUserWithRole("m12a_ph2", "guardian", "SELF", "*", "Phụ huynh Gia Bảo");
        linkVerifiedGuardian(phOtherId, stu2Id);

        return new BaseFixture(tag, yearId, term1Id, class1Id, class2Id, room1Id, room2Id,
                htId, phtId, giaovuId, vanphongId, giamthiId, toTruongId, gv1Id, gv2Id, gvBusyId,
                gvcn1Id, gvcn2Id, stu1Id, stu2Id, ph1Id, phOtherId);
    }

    // =========================================================================
    // 2.1 THI ĐUA NỀ NẾP (TD-01..03)
    // =========================================================================

    @Test
    void td01_emulationCriteriaRecordListAndDeleteWithStaleVersion() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pGt = principalOf(f.giamthiId());

        mvc.perform(get("/api/v1/emulation/criteria").with(user(pGt)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(7));

        JsonNode created = mapper.readTree(mvc.perform(post("/api/v1/emulation/entries").with(user(pGt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "yearId", f.yearId(),
                                "weekNumber", 5,
                                "entryDate", "2026-10-06",
                                "classId", f.class1Id(),
                                "criteriaCode", "GOOD_DEED",
                                "note", "Học sinh lớp 11M12A nhặt được ví trả lại bạn"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.points").value(3))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long entryId = created.get("id").asLong();

        mvc.perform(get("/api/v1/emulation/entries")
                        .param("yearId", f.yearId().toString())
                        .param("weekNumber", "5")
                        .with(user(pGt)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(1))
                .andExpect(jsonPath("$.data.summary.bonusPoints").value(3))
                .andExpect(jsonPath("$.meta.totalElements").value(1));

        // STALE_VERSION check on delete
        mvc.perform(delete("/api/v1/emulation/entries/" + entryId).param("version", "99").with(user(pGt)).with(csrf()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STALE_VERSION"));

        mvc.perform(delete("/api/v1/emulation/entries/" + entryId).param("version", "0").with(user(pGt)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deleted").value(true));
    }

    @Test
    void td02_emulationPermissionsAndStudentNoteRedaction() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pGt = principalOf(f.giamthiId());
        UserPrincipal pGv = principalOf(f.gv1Id());
        UserPrincipal pStu1 = principalOf(f.stu1Id());

        // Giáo viên bộ môn & Học sinh không được chấm thi đua -> 403
        mvc.perform(post("/api/v1/emulation/entries").with(user(pGv)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "classId", f.class1Id(), "criteriaCode", "LATE_ARRIVAL"))))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/emulation/entries").with(user(pStu1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "classId", f.class1Id(), "criteriaCode", "LATE_ARRIVAL"))))
                .andExpect(status().isForbidden());

        // Giám thị ghi biên bản có tên HS -> HS xem danh sách lớp mình không lộ tên HS khác, và bị chặn 403 nếu xem lớp khác
        mvc.perform(post("/api/v1/emulation/entries").with(user(pGt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "yearId", f.yearId(),
                                "weekNumber", 6,
                                "entryDate", "2026-10-13",
                                "classId", f.class1Id(),
                                "criteriaCode", "LATE_ARRIVAL",
                                "note", "Em Nguyễn Văn X đi trễ 10 phút"
                        ))))
                .andExpect(status().isCreated());

        String stuBody = mvc.perform(get("/api/v1/emulation/entries")
                        .param("yearId", f.yearId().toString())
                        .param("weekNumber", "6")
                        .with(user(pStu1)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(stuBody).doesNotContain("Nguyễn Văn X").contains("Đi học trễ");

        mvc.perform(get("/api/v1/emulation/entries")
                        .param("yearId", f.yearId().toString())
                        .param("classId", f.class2Id().toString())
                        .with(user(pStu1)))
                .andExpect(status().isForbidden());
    }

    @Test
    void td03_emulationWeeklyRankingIntegratesLessonLogRatings() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pGt = principalOf(f.giamthiId());

        // Tạo 1 tuần sổ đầu bài cho class1 & class2, class1 có 2 tiết xếp loại A (+4đ), class2 có 1 tiết D (-5đ)
        Long wk1Id = jdbc.queryForObject("""
                INSERT INTO lesson_log_weeks(term_id, class_id, week_number, week_start, week_end, status)
                VALUES (?, ?, 7, DATE '2026-10-19', DATE '2026-10-24', 'OPEN') RETURNING id
                """, Long.class, f.term1Id(), f.class1Id());
        Long wk2Id = jdbc.queryForObject("""
                INSERT INTO lesson_log_weeks(term_id, class_id, week_number, week_start, week_end, status)
                VALUES (?, ?, 7, DATE '2026-10-19', DATE '2026-10-24', 'OPEN') RETURNING id
                """, Long.class, f.term1Id(), f.class2Id());

        jdbc.update("""
                INSERT INTO lesson_logs(term_id, class_id, week_id, lesson_date, day_of_week, session, period_no,
                    subject_id, kind, lesson_mode, scheduled_teacher_id, actual_teacher_id, rating, status)
                VALUES (?, ?, ?, DATE '2026-10-19', 1, 'MORNING', 1, 'TOAN', 'LESSON', 'REGULAR', ?, ?, 'A', 'SIGNED'),
                       (?, ?, ?, DATE '2026-10-19', 1, 'MORNING', 2, 'TOAN', 'LESSON', 'REGULAR', ?, ?, 'A', 'SIGNED')
                """, f.term1Id(), f.class1Id(), wk1Id, f.gv1Id(), f.gv1Id(),
                f.term1Id(), f.class1Id(), wk1Id, f.gv1Id(), f.gv1Id());
        jdbc.update("""
                INSERT INTO lesson_logs(term_id, class_id, week_id, lesson_date, day_of_week, session, period_no,
                    subject_id, kind, lesson_mode, scheduled_teacher_id, actual_teacher_id, rating, status)
                VALUES (?, ?, ?, DATE '2026-10-19', 1, 'MORNING', 1, 'TOAN', 'LESSON', 'REGULAR', ?, ?, 'D', 'SIGNED')
                """, f.term1Id(), f.class2Id(), wk2Id, f.gv2Id(), f.gv2Id());

        // Cộng +5đ cho class1, trừ -3đ cho class2
        mvc.perform(post("/api/v1/emulation/entries").with(user(pGt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "yearId", f.yearId(), "weekNumber", 7, "entryDate", "2026-10-20",
                                "classId", f.class1Id(), "criteriaCode", "ACTIVITY_BONUS"))))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/v1/emulation/entries").with(user(pGt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "yearId", f.yearId(), "weekNumber", 7, "entryDate", "2026-10-20",
                                "classId", f.class2Id(), "criteriaCode", "HYGIENE_ISSUE"))))
                .andExpect(status().isCreated());

        // class1 = 100 + 5 + 4 = 109 (rank 1); class2 = 100 - 3 - 5 = 92 (rank 2)
        mvc.perform(get("/api/v1/emulation/weekly-ranking")
                        .param("yearId", f.yearId().toString())
                        .param("weekNumber", "7")
                        .with(user(pGt)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].classId").value(f.class1Id()))
                .andExpect(jsonPath("$.data.items[0].rank").value(1))
                .andExpect(jsonPath("$.data.items[0].lessonLogPoints").value(4))
                .andExpect(jsonPath("$.data.items[0].totalPoints").value(109))
                .andExpect(jsonPath("$.data.items[1].classId").value(f.class2Id()))
                .andExpect(jsonPath("$.data.items[1].lessonLogPoints").value(-5))
                .andExpect(jsonPath("$.data.items[1].totalPoints").value(92));
    }

    // =========================================================================
    // 2.2 VĂN THƯ & LỊCH CÔNG TÁC TUẦN (VT-01..03)
    // =========================================================================

    @Test
    void vt01_correspondenceAutoRegisterNoDuplicateRejectAssignAndComplete() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pVp = principalOf(f.vanphongId());
        UserPrincipal pGvu = principalOf(f.giaovuId());

        // Tự cấp số vào sổ theo năm + chiều (DEN)
        JsonNode doc1 = mapper.readTree(mvc.perform(post("/api/v1/correspondence").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "direction", "DEN",
                                "documentCode", "123/SGDĐT-" + f.tag(),
                                "agency", "Sở GD&ĐT TP.HCM",
                                "summary", "Hướng dẫn kiểm tra học kỳ I",
                                "documentDate", "2026-11-10",
                                "dueDate", "2026-12-20",
                                "attachmentName", "123-sgddt.pdf"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.registerNo").value(org.hamcrest.Matchers.startsWith("DEN-2026-")))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long doc1Id = doc1.get("id").asLong();
        String regNo1 = doc1.get("registerNo").asString();

        // Trùng số vào sổ cùng năm + chiều -> 409 DUPLICATE_REGISTER_NO
        mvc.perform(post("/api/v1/correspondence").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "direction", "DEN",
                                "registerNo", regNo1,
                                "documentCode", "124/SGDĐT-" + f.tag(),
                                "agency", "Sở GD&ĐT TP.HCM",
                                "summary", "Công văn trùng số vào sổ",
                                "documentDate", "2026-11-11"
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_REGISTER_NO"));

        // Giao xử lý với version sai -> 409 STALE_VERSION; version đúng -> IN_PROGRESS
        mvc.perform(put("/api/v1/correspondence/" + doc1Id + "/assign").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("assigneeId", f.giaovuId(), "version", 99))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STALE_VERSION"));

        mvc.perform(put("/api/v1/correspondence/" + doc1Id + "/assign").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("assigneeId", f.giaovuId(), "version", 0))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.data.version").value(1));

        // Người được giao (Giáo vụ) hoàn thành xử lý
        mvc.perform(put("/api/v1/correspondence/" + doc1Id + "/complete").with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("resolutionNote", "Đã triển khai xong", "version", 1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));
    }

    @Test
    void vt02_correspondenceOverdueFlagAndRoleIsolation() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pVp = principalOf(f.vanphongId());
        UserPrincipal pGv = principalOf(f.gv1Id());
        UserPrincipal pStu = principalOf(f.stu1Id());

        JsonNode overdueDoc = mapper.readTree(mvc.perform(post("/api/v1/correspondence").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "direction", "DEN",
                                "documentCode", "OVD-" + f.tag(),
                                "agency", "UBND huyện Hóc Môn",
                                "summary", "Công văn quá hạn xử lý",
                                "documentDate", "2026-10-01",
                                "dueDate", "2026-10-15",
                                "assigneeId", f.giaovuId()
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.overdue").value(true))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long ovdId = overdueDoc.get("id").asLong();

        mvc.perform(get("/api/v1/correspondence").param("overdueOnly", "true").with(user(pVp)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.summary.overdueCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        // Giáo viên không được giao xử lý -> 403 trên detail; Học sinh -> 403 trên toàn bộ văn thư
        mvc.perform(get("/api/v1/correspondence/" + ovdId).with(user(pGv)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/correspondence").with(user(pStu)))
                .andExpect(status().isForbidden());
    }

    @Test
    void vt03_workCalendarCrudAndPermissions() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pVp = principalOf(f.vanphongId());
        UserPrincipal pGv = principalOf(f.gv1Id());
        UserPrincipal pStu = principalOf(f.stu1Id());

        JsonNode ev = mapper.readTree(mvc.perform(post("/api/v1/work-calendar").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "eventDate", "2026-11-30",
                                "startTime", "08:00",
                                "endTime", "09:30",
                                "title", "Giao ban Ban Giám hiệu tuần 14",
                                "location", "Phòng họp BGH",
                                "leadUserId", f.htId(),
                                "scope", "BGH"
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long evId = ev.get("id").asLong();

        // Giáo viên xem được lịch công tác tuần (200 OK) nhưng không được tạo/sửa (403); Học sinh bị chặn 403
        mvc.perform(get("/api/v1/work-calendar").param("weekStart", "2026-11-30").with(user(pGv)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(1));
        mvc.perform(post("/api/v1/work-calendar").with(user(pGv)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"eventDate\":\"2026-12-01\",\"startTime\":\"08:00\",\"endTime\":\"09:00\",\"title\":\"Test\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/work-calendar").with(user(pStu)))
                .andExpect(status().isForbidden());

        // Cập nhật với STALE_VERSION -> 409, sau đó cập nhật đúng version & xóa
        mvc.perform(put("/api/v1/work-calendar/" + evId).with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("title", "Đổi tiêu đề", "version", 99))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STALE_VERSION"));

        mvc.perform(delete("/api/v1/work-calendar/" + evId).param("version", "0").with(user(pVp)).with(csrf()))
                .andExpect(status().isOk());
    }

    // =========================================================================
    // 2.3 NGHỈ PHÉP GIÁO VIÊN -> DẠY THAY (NP-01..03, GỒM TEST TIẾT TƯƠNG LAI TẠO LƯỜI)
    // =========================================================================

    @Test
    void np01_staffLeaveApprovalByVicePrincipalAndDeptHeadViewOnlyBlocked() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pGv1 = principalOf(f.gv1Id());
        UserPrincipal pTt = principalOf(f.toTruongId());
        UserPrincipal pPht = principalOf(f.phtId());

        JsonNode leave = mapper.readTree(mvc.perform(post("/api/v1/staff-leaves").with(user(pGv1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "leaveType", "SICK",
                                "fromDate", "2026-12-07",
                                "toDate", "2026-12-07",
                                "session", "MORNING",
                                "reason", "Khám bệnh định kỳ sáng thứ Hai"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long leaveId = leave.get("id").asLong();

        // Tổ trưởng chuyên môn cùng tổ XEM ĐƯỢC (200 OK) nhưng bị chặn 403 khi cố DUYỆT!
        mvc.perform(get("/api/v1/staff-leaves/" + leaveId).with(user(pTt)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(leaveId));

        mvc.perform(put("/api/v1/staff-leaves/" + leaveId + "/review").with(user(pTt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "APPROVED", "version", 0))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("STAFF_LEAVE_APPROVAL_FORBIDDEN"));

        // Phó Hiệu trưởng duyệt 1 bước -> APPROVED
        mvc.perform(put("/api/v1/staff-leaves/" + leaveId + "/review").with(user(pPht)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "APPROVED", "reviewNote", "Đồng ý nghỉ phép", "version", 0))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));
    }

    @Test
    void np02_suggestSubstitutesPrioritizesLeastLoadedFreeSameSubjectAndBlocksConflict() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pGv1 = principalOf(f.gv1Id());
        UserPrincipal pPht = principalOf(f.phtId());

        // Lập TKB PUBLISHED: Thứ 2 sáng tiết 2: gv1 dạy Toán lớp 1; gvBusy dạy Toán lớp 2; gv2 rảnh
        Long tkbVerId = jdbc.queryForObject("""
                INSERT INTO timetable_versions(term_id, name, status, generator_seed, violation_count, approved_by)
                VALUES (?, ?, 'PUBLISHED', 1, 0, ?) RETURNING id
                """, Long.class, f.term1Id(), "M12A-TKB-" + f.tag(), f.htId());
        jdbc.update("""
                INSERT INTO timetable_entries(version_id, class_id, day_of_week, session, period_no, subject_id, teacher_id, room_id, kind)
                VALUES (?, ?, 1, 'MORNING', 2, 'TOAN', ?, ?, 'LESSON'),
                       (?, ?, 1, 'MORNING', 2, 'TOAN', ?, ?, 'LESSON')
                """, tkbVerId, f.class1Id(), f.gv1Id(), f.room1Id(),
                tkbVerId, f.class2Id(), f.gvBusyId(), f.room2Id());

        LocalDate mon = LocalDate.of(2026, 12, 7);
        assertThat(mon.getDayOfWeek()).isEqualTo(DayOfWeek.MONDAY);

        JsonNode leave = mapper.readTree(mvc.perform(post("/api/v1/staff-leaves").with(user(pGv1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "leaveType", "PERSONAL",
                                "fromDate", mon.toString(),
                                "toDate", mon.toString(),
                                "session", "MORNING",
                                "reason", "Việc gia đình"
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long leaveId = leave.get("id").asLong();

        // Chưa duyệt đơn mà cố gán dạy thay -> 400 LEAVE_NOT_APPROVED
        mvc.perform(post("/api/v1/staff-leaves/" + leaveId + "/substitutions").with(user(pPht)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "lessonDate", mon.toString(), "session", "MORNING", "periodNo", 2,
                                "classId", f.class1Id(), "subjectId", "TOAN", "substituteTeacherId", f.gv2Id()))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("LEAVE_NOT_APPROVED"));

        // Duyệt đơn -> gợi ý dạy thay: PHẢI có gv2, KHÔNG có gvBusy (trùng tiết TKB)
        mvc.perform(put("/api/v1/staff-leaves/" + leaveId + "/review").with(user(pPht)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "APPROVED", "version", 0))))
                .andExpect(status().isOk());

        JsonNode suggestions = mapper.readTree(mvc.perform(get("/api/v1/staff-leaves/" + leaveId + "/suggest-substitutes").with(user(pPht)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        assertThat(suggestions.size()).isEqualTo(1);
        List<Long> candIds = new java.util.ArrayList<>();
        for (JsonNode c : suggestions.get(0).get("candidates")) candIds.add(c.get("teacherId").asLong());
        assertThat(candIds).contains(f.gv2Id()).doesNotContain(f.gvBusyId()).doesNotContain(f.gv1Id());

        // Gán gvBusy đang bận TKB -> 409 SUBSTITUTE_CONFLICT
        mvc.perform(post("/api/v1/staff-leaves/" + leaveId + "/substitutions").with(user(pPht)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "lessonDate", mon.toString(), "session", "MORNING", "periodNo", 2,
                                "classId", f.class1Id(), "subjectId", "TOAN", "substituteTeacherId", f.gvBusyId()))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SUBSTITUTE_CONFLICT"));
    }

    @Test
    void np03_futureSubstitutionAppliedWhenLessonLogLazilyCreated() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pGv1 = principalOf(f.gv1Id());
        UserPrincipal pGv2 = principalOf(f.gv2Id());
        UserPrincipal pPht = principalOf(f.phtId());

        Long tkbVerId = jdbc.queryForObject("""
                INSERT INTO timetable_versions(term_id, name, status, generator_seed, violation_count, approved_by)
                VALUES (?, ?, 'PUBLISHED', 1, 0, ?) RETURNING id
                """, Long.class, f.term1Id(), "M12A-TKB-FUT-" + f.tag(), f.htId());
        jdbc.update("""
                INSERT INTO timetable_entries(version_id, class_id, day_of_week, session, period_no, subject_id, teacher_id, room_id, kind)
                VALUES (?, ?, 1, 'MORNING', 3, 'TOAN', ?, ?, 'LESSON')
                """, tkbVerId, f.class1Id(), f.gv1Id(), f.room1Id());

        LocalDate futureMonday = LocalDate.of(2026, 12, 7);
        // Đảm bảo CHƯA có dòng lesson_logs nào cho ngày tương lai này
        Long beforeLogs = jdbc.queryForObject(
                "SELECT count(*) FROM lesson_logs WHERE class_id = ? AND lesson_date = ?",
                Long.class, f.class1Id(), futureMonday);
        assertThat(beforeLogs).isEqualTo(0L);

        // Tạo đơn nghỉ, duyệt và gán dạy thay cho ngày tương lai (chưa có dòng lesson_logs)
        Long leaveId = mapper.readTree(mvc.perform(post("/api/v1/staff-leaves").with(user(pGv1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "leaveType", "OFFICIAL_DUTY",
                                "fromDate", futureMonday.toString(),
                                "toDate", futureMonday.toString(),
                                "session", "MORNING",
                                "reason", "Tập huấn chương trình mới"
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data").get("id").asLong();

        mvc.perform(put("/api/v1/staff-leaves/" + leaveId + "/review").with(user(pPht)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("decision", "APPROVED", "version", 0))))
                .andExpect(status().isOk());

        JsonNode subNode = mapper.readTree(mvc.perform(post("/api/v1/staff-leaves/" + leaveId + "/substitutions").with(user(pPht)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "lessonDate", futureMonday.toString(), "session", "MORNING", "periodNo", 3,
                                "classId", f.class1Id(), "subjectId", "TOAN", "substituteTeacherId", f.gv2Id(),
                                "note", "Dạy thay tiết tương lai theo quyết định PHT"
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long subId = subNode.get("id").asLong();
        assertThat(subNode.get("lessonLogId").isNull()).isTrue();

        // Mở Sổ đầu bài ngày tương lai đó -> LessonLogService tạo lười và TỰ ĐỘNG áp SUBSTITUTE + actualTeacherId = gv2!
        JsonNode myLessons = mapper.readTree(mvc.perform(get("/api/v1/lesson-logs/my-lessons")
                        .param("termId", f.term1Id().toString())
                        .param("date", futureMonday.toString())
                        .with(user(pGv2)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        assertThat(myLessons.size()).isEqualTo(1);
        assertThat(myLessons.get(0).get("lessonMode").asString()).isEqualTo("SUBSTITUTE");
        assertThat(myLessons.get(0).get("actualTeacherId").asLong()).isEqualTo(f.gv2Id());
        assertThat(myLessons.get(0).get("scheduledTeacherId").asLong()).isEqualTo(f.gv1Id());

        // Đồng thời staff_substitutions.lesson_log_id đã được liên kết ngược tự động!
        Long linkedLogId = jdbc.queryForObject(
                "SELECT lesson_log_id FROM staff_substitutions WHERE id = ?", Long.class, subId);
        assertThat(linkedLogId).isEqualTo(myLessons.get(0).get("id").asLong());
    }

    // =========================================================================
    // 2.4 HỌP PHỤ HUYNH (HP-01..03)
    // =========================================================================

    @Test
    void hp01_parentMeetingLifecycleInvitationsRsvpAttendanceAndMinutes() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pGvcn1 = principalOf(f.gvcn1Id());
        UserPrincipal pPh1 = principalOf(f.ph1Id());

        JsonNode created = mapper.readTree(mvc.perform(post("/api/v1/parent-meetings").with(user(pGvcn1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "yearId", f.yearId(),
                                "classId", f.class1Id(),
                                "phase", "MID_TERM_1",
                                "title", "Họp phụ huynh giữa HK1 lớp 11M12A",
                                "meetingDate", "2026-12-06",
                                "startTime", "08:00",
                                "endTime", "09:30",
                                "location", "Phòng M12A 1",
                                "agenda", "Sơ kết giữa HK1"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.invitedCount").value(1))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long meetingId = created.get("id").asLong();

        // Gửi giấy mời đa kênh M9 (lần 1 tạo thông báo, lần 2 chống trùng)
        mvc.perform(post("/api/v1/parent-meetings/" + meetingId + "/send-invitations").with(user(pGvcn1)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.studentsInvited").value(1))
                .andExpect(jsonPath("$.data.notificationsCreated").value(org.hamcrest.Matchers.greaterThanOrEqualTo(3)));

        mvc.perform(post("/api/v1/parent-meetings/" + meetingId + "/send-invitations").with(user(pGvcn1)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.notificationsCreated").value(0))
                .andExpect(jsonPath("$.data.skippedDuplicates").value(org.hamcrest.Matchers.greaterThanOrEqualTo(3)));

        // Phụ huynh xác nhận tham dự (RSVP)
        mvc.perform(put("/api/v1/parent-meetings/" + meetingId + "/rsvp").with(user(pPh1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "studentId", f.stu1Id(), "rsvpStatus", "ATTENDING", "note", "Sẽ tham dự đúng giờ"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rsvpStatus").value("ATTENDING"));

        // GVCN điểm danh (kiểm tra STALE_VERSION) + lưu biên bản chốt COMPLETED
        mvc.perform(put("/api/v1/parent-meetings/" + meetingId + "/attendance").with(user(pGvcn1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "version", 99,
                                "items", List.of(Map.of("studentId", f.stu1Id(), "attendanceStatus", "PRESENT"))))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STALE_VERSION"));

        mvc.perform(put("/api/v1/parent-meetings/" + meetingId + "/attendance").with(user(pGvcn1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "version", 0,
                                "items", List.of(Map.of("studentId", f.stu1Id(), "attendanceStatus", "PRESENT", "attendeeName", "Phụ huynh Minh Thư"))))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.attendedCount").value(1));

        mvc.perform(put("/api/v1/parent-meetings/" + meetingId + "/minutes").with(user(pGvcn1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "version", 1,
                                "minutes", "Biên bản họp phụ huynh giữa HK1: thống nhất kế hoạch ôn tập cuối kỳ.",
                                "status", "COMPLETED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                .andExpect(jsonPath("$.data.hasMinutes").value(true));
    }

    @Test
    void hp02_parentMeetingPermissionsAndScopeIsolation() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pGvcn1 = principalOf(f.gvcn1Id());
        UserPrincipal pGvcn2 = principalOf(f.gvcn2Id());
        UserPrincipal pPhOther = principalOf(f.phOtherId());
        UserPrincipal pStu1 = principalOf(f.stu1Id());

        // GVCN lớp 2 không được tạo họp cho lớp 1 -> 403
        mvc.perform(post("/api/v1/parent-meetings").with(user(pGvcn2)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "classId", f.class1Id(), "phase", "SPECIAL", "title", "Test",
                                "meetingDate", "2026-12-06", "startTime", "08:00", "endTime", "09:00", "location", "P1"))))
                .andExpect(status().isForbidden());

        Long meetingId = mapper.readTree(mvc.perform(post("/api/v1/parent-meetings").with(user(pGvcn1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "classId", f.class1Id(), "phase", "SPECIAL", "title", "Họp lớp 1",
                                "meetingDate", "2026-12-06", "startTime", "08:00", "endTime", "09:00", "location", "P1"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data").get("id").asLong();

        // Phụ huynh lớp khác & Học sinh không được RSVP / xem chi tiết lớp khác
        mvc.perform(get("/api/v1/parent-meetings/" + meetingId).with(user(pPhOther)))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/parent-meetings/" + meetingId + "/rsvp").with(user(pPhOther)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("studentId", f.stu1Id(), "rsvpStatus", "ATTENDING"))))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/parent-meetings/" + meetingId + "/rsvp").with(user(pStu1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("rsvpStatus", "ATTENDING"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void hp03_parentMeetingListSummaryAndGuardianRsvpVisibility() throws Exception {
        BaseFixture f = setupFixture();
        UserPrincipal pGvcn1 = principalOf(f.gvcn1Id());
        UserPrincipal pPh1 = principalOf(f.ph1Id());

        Long meetingId = mapper.readTree(mvc.perform(post("/api/v1/parent-meetings").with(user(pGvcn1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "yearId", f.yearId(),
                                "classId", f.class1Id(),
                                "phase", "START_OF_YEAR",
                                "title", "Họp đầu năm lớp 11M12A",
                                "meetingDate", "2026-09-13",
                                "startTime", "08:00",
                                "endTime", "10:00",
                                "location", "Phòng M12A 1"
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data").get("id").asLong();

        mvc.perform(put("/api/v1/parent-meetings/" + meetingId + "/rsvp").with(user(pPh1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("rsvpStatus", "DELEGATED", "note", "Ông ngoại đi thay"))))
                .andExpect(status().isOk());

        mvc.perform(put("/api/v1/parent-meetings/" + meetingId + "/attendance").with(user(pGvcn1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "version", 0,
                                "items", List.of(Map.of("studentId", f.stu1Id(), "attendanceStatus", "PRESENT"))))))
                .andExpect(status().isOk());

        mvc.perform(put("/api/v1/parent-meetings/" + meetingId + "/minutes").with(user(pGvcn1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("version", 1, "minutes", "Đã thông qua kế hoạch năm học."))))
                .andExpect(status().isOk());

        // Phụ huynh xem danh sách: thấy myRsvpStatus = DELEGATED và summary.averageAttendanceRate = 100.0
        mvc.perform(get("/api/v1/parent-meetings").param("yearId", f.yearId().toString()).with(user(pPh1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].myRsvpStatus").value("DELEGATED"))
                .andExpect(jsonPath("$.data.items[0].hasMinutes").value(true))
                .andExpect(jsonPath("$.data.summary.completed").value(1))
                .andExpect(jsonPath("$.data.summary.averageAttendanceRate").value(100.0));
    }
}
