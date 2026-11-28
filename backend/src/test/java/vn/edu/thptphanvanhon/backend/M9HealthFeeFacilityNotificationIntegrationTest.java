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
class M9HealthFeeFacilityNotificationIntegrationTest extends AbstractIntegrationTest {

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
                VALUES (?, ?, 'hash', ?, ?, '0003999001', 'ACTIVE') RETURNING id
                """, Long.class, uname, uname + "@demo.example.test", fullName, uname.toUpperCase());
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, ?, ?, ?)",
                id, roleId, scopeType, scopeId);
        return id;
    }

    private Long createStudent(String prefix, String stuCode, String fullName) {
        Long id = createUserWithRole(prefix, "student", "SELF", "*", fullName);
        jdbc.update("""
                INSERT INTO students(id, student_code, gender, date_of_birth, enrollment_year, status)
                VALUES (?, ?, 'MALE', DATE '2010-05-10', 2025, 'STUDYING')
                """, id, stuCode);
        return id;
    }

    private Long linkVerifiedGuardian(Long guardianUserId, Long studentId) {
        Long gid = jdbc.queryForObject("""
                INSERT INTO guardians(user_id, relationship, occupation, address)
                VALUES (?, 'MOTHER', 'Nhân viên', 'Xã Bà Điểm, TP.HCM') RETURNING id
                """, Long.class, guardianUserId);
        jdbc.update("""
                INSERT INTO guardian_student_links(guardian_id, student_id, relationship, status)
                VALUES (?, ?, 'MOTHER', 'VERIFIED')
                """, gid, studentId);
        return gid;
    }

    @Test
    void endToEndHealthFeeFacilityNotificationAndPriorYearAttendanceAi() throws Exception {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();

        // Setup isolated current + prior academic year in transaction
        jdbc.update("UPDATE academic_years SET is_current = false WHERE is_current = true");
        jdbc.update("UPDATE terms SET is_current = false WHERE is_current = true");

        Long priorYearId = jdbc.queryForObject(
                "INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2025-09-05','2026-05-31',false) RETURNING id",
                Long.class, "M9-PRIOR-2025-2026-" + tag);
        Long curYearId = jdbc.queryForObject(
                "INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2026-09-05','2027-05-31',true) RETURNING id",
                Long.class, "M9-CUR-2026-2027-" + tag);
        Long curTerm1Id = jdbc.queryForObject(
                "INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date,is_current) VALUES (?,'Học kỳ 1',1,'2026-09-05','2027-01-15',true) RETURNING id",
                Long.class, curYearId);

        Long yteId = createUserWithRole("m9_yte", "y_te", "GLOBAL", "*", "Y tế M9");
        Long ketoanId = createUserWithRole("m9_kt", "ke_toan", "GLOBAL", "*", "Kế toán M9");
        Long vanphongId = createUserWithRole("m9_vp", "van_phong", "GLOBAL", "*", "Văn phòng M9");
        Long htId = createUserWithRole("m9_ht", "hieu_truong", "GLOBAL", "*", "Hiệu trưởng M9");
        Long gvcn1Id = createUserWithRole("m9_gvcn1", "gv_chunhiem", "GLOBAL", "*", "GVCN Lớp 1");
        Long gvcn2Id = createUserWithRole("m9_gvcn2", "gv_chunhiem", "GLOBAL", "*", "GVCN Lớp 2");
        Long teacherId = createUserWithRole("m9_gv", "teacher", "GLOBAL", "*", "Giáo viên M9");

        Long roomId = jdbc.queryForObject("""
                INSERT INTO rooms(code, name, type, capacity)
                VALUES (?, 'Phòng Lab M9', 'LAB', 40) RETURNING id
                """, Long.class, "M9-LAB-" + tag);

        Long priorClassId = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, room_number, session, student_count)
                VALUES (?, ?, 10, ?, ?, 'AFTERNOON', 1) RETURNING id
                """, Long.class, priorYearId, "10M9-" + tag, gvcn1Id, "R01-" + tag);
        Long class1Id = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, room_number, session, student_count)
                VALUES (?, ?, 11, ?, ?, 'MORNING', 2) RETURNING id
                """, Long.class, curYearId, "11M9A-" + tag, gvcn1Id, "R02-" + tag);
        Long class2Id = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, room_number, session, student_count)
                VALUES (?, ?, 11, ?, ?, 'MORNING', 0) RETURNING id
                """, Long.class, curYearId, "11M9B-" + tag, gvcn2Id, "R03-" + tag);

        Long stu1Id = createStudent("m9_stu1", "M9-HS-01-" + tag, "Nguyễn Minh Khôi");
        Long stu2Id = createStudent("m9_stu2", "M9-HS-02-" + tag, "Trần Ngọc Lan");
        jdbc.update("INSERT INTO enrollments(student_id, class_id, academic_year_id, status) VALUES (?, ?, ?, 'STUDYING')",
                stu1Id, priorClassId, priorYearId);
        jdbc.update("INSERT INTO enrollments(student_id, class_id, academic_year_id, status) VALUES (?, ?, ?, 'STUDYING')",
                stu1Id, class1Id, curYearId);
        jdbc.update("INSERT INTO enrollments(student_id, class_id, academic_year_id, status) VALUES (?, ?, ?, 'STUDYING')",
                stu2Id, class1Id, curYearId);

        Long ph1Id = createUserWithRole("m9_ph1", "guardian", "SELF", "*", "Phụ huynh Minh Khôi");
        linkVerifiedGuardian(ph1Id, stu1Id);
        Long ph2Id = createUserWithRole("m9_ph2", "guardian", "SELF", "*", "Phụ huynh Ngọc Lan");
        linkVerifiedGuardian(ph2Id, stu2Id);

        UserPrincipal pYte = principalOf(yteId);
        UserPrincipal pKt = principalOf(ketoanId);
        UserPrincipal pVp = principalOf(vanphongId);
        UserPrincipal pHt = principalOf(htId);
        UserPrincipal pGvcn1 = principalOf(gvcn1Id);
        UserPrincipal pGvcn2 = principalOf(gvcn2Id);
        UserPrincipal pTeacher = principalOf(teacherId);
        UserPrincipal pStu1 = principalOf(stu1Id);
        UserPrincipal pPh1 = principalOf(ph1Id);

        // =====================================================================
        // 1. Y TẾ HỌC ĐƯỜNG: hồ sơ nhạy cảm + audit + GVCN chỉ xem cảnh báo + phát thông báo y tế
        // =====================================================================
        mvc.perform(put("/api/v1/health/students/" + stu1Id).with(user(pYte)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.ofEntries(
                                Map.entry("bloodType", "O+"),
                                Map.entry("heightCm", 170.0),
                                Map.entry("weightKg", 60.0),
                                Map.entry("visionLeft", 6.0),
                                Map.entry("visionRight", 6.5),
                                Map.entry("allergies", "Dị ứng hải sản"),
                                Map.entry("chronicConditions", "Chẩn đoán nội bộ không lộ cho GVCN"),
                                Map.entry("specialCareNote", "Mang thuốc dị ứng dự phòng"),
                                Map.entry("emergencyContactName", "Phụ huynh Minh Khôi"),
                                Map.entry("emergencyContactPhone", "0003999001"),
                                Map.entry("insuranceCardNo", "DS-BHYT-T-" + tag),
                                Map.entry("insuranceValidFrom", "2026-01-01"),
                                Map.entry("insuranceValidTo", "2027-06-30")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.bmi").value(20.8))
                .andExpect(jsonPath("$.data.bmiCategory").value("NORMAL"))
                .andExpect(jsonPath("$.data.hasMyopia").value(true))
                .andExpect(jsonPath("$.data.hasAlert").value(true));

        mvc.perform(post("/api/v1/health/checkups").with(user(pYte)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "studentId", stu1Id,
                                "academicYearId", curYearId,
                                "checkupDate", "2026-09-22",
                                "heightCm", 171.0,
                                "weightKg", 62.0,
                                "visionLeft", 6.0,
                                "visionRight", 6.0,
                                "conclusion", "Sức khỏe loại II — cận thị nhẹ"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.bmiCategory").value("NORMAL"));

        // Ghi nhận lượt đến phòng y tế với sentHome=true -> tự phát MEDICAL_VISIT đa kênh cho PH
        mvc.perform(post("/api/v1/health/visits").with(user(pYte)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "studentId", stu1Id,
                                "symptoms", "Sốt 38.2 độ, đau đầu",
                                "temperatureC", 38.2,
                                "treatment", "Chườm ấm, liên hệ phụ huynh đón về",
                                "notifiedGuardian", true,
                                "sentHome", true,
                                "status", "SENT_HOME"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("SENT_HOME"));

        Long medDeliveries = jdbc.queryForObject(
                "SELECT count(*) FROM multichannel_deliveries WHERE event_type = 'MEDICAL_VISIT' AND student_id = ? AND recipient_user_id = ?",
                Long.class, stu1Id, ph1Id);
        assertThat(medDeliveries).isGreaterThanOrEqualTo(3L); // IN_APP + EMAIL + ZALO_SIMULATED mặc định bật

        // Kiểm tra nội dung kênh ngoài (EMAIL/ZALO_SIMULATED) không lộ triệu chứng sức khỏe chi tiết, còn IN_APP có chi tiết
        String inAppMedBody = jdbc.queryForObject(
                "SELECT body FROM multichannel_deliveries WHERE event_type = 'MEDICAL_VISIT' AND student_id = ? AND recipient_user_id = ? AND channel = 'IN_APP' LIMIT 1",
                String.class, stu1Id, ph1Id);
        String emailMedBody = jdbc.queryForObject(
                "SELECT body FROM multichannel_deliveries WHERE event_type = 'MEDICAL_VISIT' AND student_id = ? AND recipient_user_id = ? AND channel = 'EMAIL' LIMIT 1",
                String.class, stu1Id, ph1Id);
        assertThat(inAppMedBody).contains("38.2");
        assertThat(emailMedBody).doesNotContain("38.2").contains("đăng nhập Cổng nội bộ");

        // Y tế xem chi tiết -> 200 OK và ghi audit HEALTH_RECORD_READ
        mvc.perform(get("/api/v1/health/students/" + stu1Id).with(user(pYte)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.checkups.length()").value(1))
                .andExpect(jsonPath("$.data.visits.length()").value(1));
        Long healthAuditCnt = jdbc.queryForObject(
                "SELECT count(*) FROM audit_logs WHERE action = 'HEALTH_RECORD_READ' AND resource_id = ?",
                Long.class, stu1Id.toString());
        assertThat(healthAuditCnt).isGreaterThanOrEqualTo(1L);

        // GVCN cố gọi chi tiết hồ sơ y tế HS lớp mình -> BẮT BUỘC 403 HEALTH_PRIVACY_FORBIDDEN
        mvc.perform(get("/api/v1/health/students/" + stu1Id).with(user(pGvcn1)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("HEALTH_PRIVACY_FORBIDDEN"));

        // GVCN đúng lớp gọi /classes/{classId}/alerts -> 200 OK chỉ thấy allergies + careAlerts (KHÔNG lộ chronicConditions); GVCN lớp khác -> 403
        String alertsBody = mvc.perform(get("/api/v1/health/classes/" + class1Id + "/alerts").with(user(pGvcn1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.alertCount").value(1))
                .andExpect(jsonPath("$.data.alerts[0].allergies").value("Dị ứng hải sản"))
                .andExpect(jsonPath("$.data.alerts[0].careAlerts").value("Mang thuốc dị ứng dự phòng"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(alertsBody).doesNotContain("Chẩn đoán nội bộ không lộ cho GVCN").doesNotContain("chronicConditions");
        mvc.perform(get("/api/v1/health/classes/" + class1Id + "/alerts").with(user(pGvcn2)))
                .andExpect(status().isForbidden());

        // Chính HS & PH VERIFIED xem /me -> 200 OK; stats cho Y tế -> 200 OK
        mvc.perform(get("/api/v1/health/me").with(user(pStu1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.profile.studentId").value(stu1Id));
        mvc.perform(get("/api/v1/health/me").with(user(pPh1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.profile.studentId").value(stu1Id));
        mvc.perform(get("/api/v1/health/stats").param("academicYearId", curYearId.toString()).with(user(pYte)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.checkupsCount").value(1));

        // =====================================================================
        // 2. KHOẢN THU MÔ PHỎNG: Học phí 0đ (miễn NQ 217/2025/QH15) + BHYT/dịch vụ + hỗ trợ 50% + thu thủ công + biên lai HTML + Excel + nhắc nợ
        // =====================================================================
        mvc.perform(post("/api/v1/fees/categories").with(user(pKt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "code", "HP-M9-" + tag,
                                "academicYearId", curYearId,
                                "name", "Học phí công lập — Miễn theo Nghị quyết 217/2025/QH15",
                                "feeGroup", "TUITION",
                                "amountVnd", 0,
                                "dueDate", "2026-10-30",
                                "isMandatory", true
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.isIllustrative").value(true));

        mvc.perform(post("/api/v1/fees/categories").with(user(pKt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "code", "BHYT-M9-" + tag,
                                "academicYearId", curYearId,
                                "name", "Bảo hiểm y tế học sinh (minh họa)",
                                "feeGroup", "INSURANCE",
                                "amountVnd", 800000,
                                "dueDate", "2026-10-30",
                                "isMandatory", true
                        ))))
                .andExpect(status().isCreated());

        mvc.perform(post("/api/v1/fees/categories").with(user(pKt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "code", "DV-M9-" + tag,
                                "academicYearId", curYearId,
                                "name", "Dịch vụ dùng chung (minh họa — cần kế toán xác nhận)",
                                "feeGroup", "SHARED_SERVICE",
                                "amountVnd", 400000,
                                "dueDate", "2026-10-30",
                                "isMandatory", true
                        ))))
                .andExpect(status().isCreated());

        // Hỗ trợ/giảm 50% BHYT & khoản dịch vụ cho stu1 (tổng 1.200.000 -> giảm 600.000 -> phải nộp 600.000)
        mvc.perform(put("/api/v1/fees/exemptions").with(user(pKt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "studentId", stu1Id,
                                "academicYearId", curYearId,
                                "exemptionType", "REDUCE_50",
                                "reason", "Hoàn cảnh khó khăn (minh họa)",
                                "decisionNo", "QD-M9-01"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.discountPercent").value(50));

        // Lập phiếu thu hàng loạt (idempotent)
        mvc.perform(post("/api/v1/fees/invoices/generate").with(user(pKt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("academicYearId", curYearId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.createdCount").value(2));

        // Lấy phiếu thu của stu1 & stu2
        JsonNode invList = mapper.readTree(mvc.perform(get("/api/v1/fees/invoices")
                        .param("academicYearId", curYearId.toString()).with(user(pKt)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long stu1InvId = null;
        Long stu2InvId = null;
        for (JsonNode n : invList) {
            if (n.get("studentId").asLong() == stu1Id) {
                stu1InvId = n.get("id").asLong();
                assertThat(n.get("discountAmountVnd").asLong()).isEqualTo(600000L);
                assertThat(n.get("payableAmountVnd").asLong()).isEqualTo(600000L);
            } else if (n.get("studentId").asLong() == stu2Id) {
                stu2InvId = n.get("id").asLong();
                assertThat(n.get("payableAmountVnd").asLong()).isEqualTo(1200000L);
            }
        }
        assertThat(stu1InvId).isNotNull();
        assertThat(stu2InvId).isNotNull();

        // Ghi nhận nộp 1 phần (CASH) -> kiểm tra chặn nộp vượt -> nộp phần còn lại (BANK_TRANSFER_RECORDED) -> PAID
        mvc.perform(post("/api/v1/fees/invoices/" + stu1InvId + "/record-payment").with(user(pKt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "amountVnd", 200000,
                                "paymentMethod", "CASH",
                                "paymentNote", "Thu đợt 1 tiền mặt (minh họa)"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PARTIAL"))
                .andExpect(jsonPath("$.data.remainingAmountVnd").value(400000));

        mvc.perform(post("/api/v1/fees/invoices/" + stu1InvId + "/record-payment").with(user(pKt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "amountVnd", 900000,
                                "paymentMethod", "CASH"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("FEE_OVERPAYMENT"));

        mvc.perform(post("/api/v1/fees/invoices/" + stu1InvId + "/record-payment").with(user(pKt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "amountVnd", 400000,
                                "paymentMethod", "BANK_TRANSFER_RECORDED",
                                "paymentNote", "Thu đủ đợt 2 chuyển khoản (minh họa)"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PAID"))
                .andExpect(jsonPath("$.data.remainingAmountVnd").value(0));

        // Biên lai in HTML & xuất Excel .xlsx & công nợ lớp cho GVCN & /me cho PH & nhắc khoản thu
        String receiptHtml = mvc.perform(get("/api/v1/fees/invoices/" + stu1InvId + "/receipt").with(user(pPh1)))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", org.hamcrest.Matchers.containsString("text/html")))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(receiptHtml).contains("Số tiền minh họa").contains("Nguyễn Minh Khôi");

        byte[] xlsxBytes = mvc.perform(get("/api/v1/fees/export")
                        .param("academicYearId", curYearId.toString()).with(user(pKt)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(xlsxBytes.length).isGreaterThan(1000);
        assertThat(xlsxBytes[0]).isEqualTo((byte) 'P');
        assertThat(xlsxBytes[1]).isEqualTo((byte) 'K');

        mvc.perform(get("/api/v1/fees/classes/" + class1Id + "/debt")
                        .param("academicYearId", curYearId.toString()).with(user(pGvcn1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.debtors.length()").value(1));

        // Gọi /fees/me KHÔNG truyền academicYearId (như UI/QC gọi thật) cho cả HS lẫn PH (có và không có studentId)
        mvc.perform(get("/api/v1/fees/me").with(user(pStu1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.studentId").value(stu1Id))
                .andExpect(jsonPath("$.data.invoices[0].status").value("PAID"))
                .andExpect(jsonPath("$.data.invoices[0].payableAmountVnd").value(600000))
                .andExpect(jsonPath("$.data.invoices[0].paidAmountVnd").value(600000));
        mvc.perform(get("/api/v1/fees/me").with(user(pPh1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.studentId").value(stu1Id))
                .andExpect(jsonPath("$.data.invoices[0].payableAmountVnd").value(600000))
                .andExpect(jsonPath("$.data.invoices[0].paidAmountVnd").value(600000));
        mvc.perform(get("/api/v1/fees/me").param("studentId", stu1Id.toString()).with(user(pPh1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.invoices[0].status").value("PAID"));
        mvc.perform(get("/api/v1/fees/me").param("academicYearId", curYearId.toString()).with(user(pPh1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.invoices[0].status").value("PAID"));

        mvc.perform(post("/api/v1/fees/invoices/" + stu2InvId + "/remind").with(user(pKt)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.createdCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(3)));

        // =====================================================================
        // 3. CƠ SỞ VẬT CHẤT: tài sản + đặt phòng kiểm trùng TKB / đặt phòng / kỳ thi + báo hỏng + kiểm kê
        // =====================================================================
        JsonNode assetNode = mapper.readTree(mvc.perform(post("/api/v1/facilities/assets").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "assetCode", "M9-TB-" + tag,
                                "name", "Máy chiếu di động M9",
                                "category", "PROJECTOR",
                                "roomId", roomId,
                                "quantity", 2,
                                "yearInUse", 2025,
                                "unitValueVnd", 15000000,
                                "bookable", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long assetId = assetNode.get("id").asLong();

        // Tạo 1 tiết TKB PUBLISHED tại roomId vào Thứ 2 (dow=1) sáng tiết 2
        Long tkbVerId = jdbc.queryForObject("""
                INSERT INTO timetable_versions(term_id, name, status, generator_seed, violation_count, approved_by)
                VALUES (?, ?, 'PUBLISHED', 1, 0, ?) RETURNING id
                """, Long.class, curTerm1Id, "M9-TKB-" + tag, htId);
        jdbc.update("""
                INSERT INTO timetable_entries(version_id, class_id, day_of_week, session, period_no, subject_id, teacher_id, room_id, kind)
                VALUES (?, ?, 1, 'MORNING', 2, 'TIN_HOC', ?, ?, 'LESSON')
                """, tkbVerId, class1Id, teacherId, roomId);

        // Tạo 1 phòng thi tập trung tại roomId vào Thứ 4 (2026-11-04) sáng
        Long examSessId = jdbc.queryForObject("""
                INSERT INTO exam_sessions(code, name, exam_type, academic_year_id, term_id, start_date, end_date, max_students_per_room, status, created_by)
                VALUES (?, 'Thi M9', 'MIDTERM', ?, ?, DATE '2026-11-02', DATE '2026-11-07', 24, 'PLANNED', ?) RETURNING id
                """, Long.class, "M9-KT-" + tag, curYearId, curTerm1Id, htId);
        Long examSchedId = jdbc.queryForObject("""
                INSERT INTO exam_schedules(session_id, grade, subject_id, exam_date, shift, start_time, end_time, duration_min)
                VALUES (?, 11, 'TOAN', DATE '2026-11-04', 'MORNING_1', TIME '07:30', TIME '09:00', 90) RETURNING id
                """, Long.class, examSessId);
        jdbc.update("""
                INSERT INTO exam_rooms(session_id, schedule_id, room_id, room_order, room_label, max_capacity, seat_cols, seat_rows)
                VALUES (?, ?, ?, 1, 'Phòng thi 01', 24, 4, 6)
                """, examSessId, examSchedId, roomId);

        LocalDate monday = LocalDate.of(2026, 10, 12); // Thứ 2 nằm trong HK1
        assertThat(monday.getDayOfWeek()).isEqualTo(DayOfWeek.MONDAY);

        // (a) Đặt phòng trùng TKB PUBLISHED (Thứ 2 sáng tiết 1-2) -> 409 FACILITY_BOOKING_CONFLICT
        mvc.perform(post("/api/v1/facilities/bookings").with(user(pTeacher)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "roomId", roomId,
                                "bookingDate", monday.toString(),
                                "session", "MORNING",
                                "startPeriod", 1,
                                "endPeriod", 2,
                                "purpose", "Trùng TKB"
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FACILITY_BOOKING_CONFLICT"));

        // (b) Đặt phòng trùng phòng thi tập trung (2026-11-04 sáng) -> 409 FACILITY_BOOKING_CONFLICT
        mvc.perform(post("/api/v1/facilities/bookings").with(user(pTeacher)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "roomId", roomId,
                                "bookingDate", "2026-11-04",
                                "session", "MORNING",
                                "startPeriod", 1,
                                "endPeriod", 2,
                                "purpose", "Trùng kỳ thi tập trung"
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FACILITY_BOOKING_CONFLICT"));

        // (c) Đặt khung trống (Thứ 2 sáng tiết 3-4) -> 201 Created; đặt đè tiết 4-5 -> 409; hủy -> đặt lại 201
        JsonNode bookingNode = mapper.readTree(mvc.perform(post("/api/v1/facilities/bookings").with(user(pTeacher)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "roomId", roomId,
                                "assetId", assetId,
                                "bookingDate", monday.toString(),
                                "session", "MORNING",
                                "startPeriod", 3,
                                "endPeriod", 4,
                                "purpose", "Thực hành Tin học nâng cao",
                                "classId", class1Id
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long bookingId = bookingNode.get("id").asLong();

        mvc.perform(post("/api/v1/facilities/bookings").with(user(pGvcn1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "roomId", roomId,
                                "bookingDate", monday.toString(),
                                "session", "MORNING",
                                "startPeriod", 4,
                                "endPeriod", 5,
                                "purpose", "Trùng lượt đặt trước"
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FACILITY_BOOKING_CONFLICT"));

        mvc.perform(post("/api/v1/facilities/bookings/" + bookingId + "/cancel").with(user(pTeacher)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));

        // (d) Báo hỏng thiết bị -> ASSIGNED -> COMPLETED
        JsonNode ticketNode = mapper.readTree(mvc.perform(post("/api/v1/facilities/maintenance").with(user(pTeacher)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "roomId", roomId,
                                "assetId", assetId,
                                "title", "Đèn chiếu mờ",
                                "description", "Cần vệ sinh bóng chiếu và kiểm tra dây HDMI",
                                "priority", "HIGH"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("REPORTED"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long ticketId = ticketNode.get("id").asLong();

        assertThat(jdbc.queryForObject("SELECT condition_status FROM facility_assets WHERE id = ?", String.class, assetId))
                .isEqualTo("NEEDS_REPAIR");

        mvc.perform(put("/api/v1/facilities/maintenance/" + ticketId + "/assign").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("assignedTo", vanphongId, "note", "Xử lý trong ngày"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ASSIGNED"));

        mvc.perform(put("/api/v1/facilities/maintenance/" + ticketId + "/complete").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("resolutionNote", "Đã thay dây HDMI", "assetConditionAfter", "GOOD"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        assertThat(jdbc.queryForObject("SELECT condition_status FROM facility_assets WHERE id = ?", String.class, assetId))
                .isEqualTo("GOOD");

        // (e) Kiểm kê cuối năm: tạo -> cập nhật -> chốt COMPLETED; Học sinh bị chặn 403
        JsonNode invNode = mapper.readTree(mvc.perform(post("/api/v1/facilities/inventories").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("academicYearId", curYearId, "title", "Kiểm kê M9"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        Long inventoryId = invNode.get("summary").get("id").asLong();

        mvc.perform(put("/api/v1/facilities/inventories/" + inventoryId + "/items").with(user(pVp)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("items", List.of(Map.of(
                                "assetId", assetId,
                                "actualQty", 2,
                                "observedCondition", "GOOD",
                                "discrepancyNote", "Đủ số lượng"
                        ))))))
                .andExpect(status().isOk());

        mvc.perform(post("/api/v1/facilities/inventories/" + inventoryId + "/complete").with(user(pVp)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.summary.status").value("COMPLETED"));

        // Kiểm tra GET /facilities/inventories KHÔNG truyền academicYearId không bị lỗi null-param PG
        mvc.perform(get("/api/v1/facilities/inventories").with(user(pVp)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        mvc.perform(get("/api/v1/facilities/rooms").with(user(pStu1)))
                .andExpect(status().isForbidden());

        // =====================================================================
        // 4. THÔNG BÁO ĐA KÊNH: preferences + dispatch-events chống trùng + đọc + thống kê + giữ nguyên 4 API cũ
        // =====================================================================
        // Thử tắt inAppEnabled=false -> hệ thống BẮT BUỘC giữ inAppEnabled=true (không cho tắt IN_APP)
        mvc.perform(put("/api/v1/notifications/preferences").with(user(pPh1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "inAppEnabled", false,
                                "emailEnabled", true,
                                "smsEnabled", true,
                                "zaloEnabled", true,
                                "notifyLibrary", false
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.inAppEnabled").value(true))
                .andExpect(jsonPath("$.data.smsEnabled").value(true))
                .andExpect(jsonPath("$.data.notifyLibrary").value(false));

        // Thêm 1 buổi vắng cho stu1 để dispatch-events bắt sự kiện ABSENCE_ALERT
        Long attSessId = jdbc.queryForObject("""
                INSERT INTO attendance_sessions(class_id, session_date, session_type, is_locked)
                VALUES (?, DATE '2026-10-15', 'MORNING', true) RETURNING id
                """, Long.class, class1Id);
        jdbc.update("INSERT INTO attendance_records(session_id, student_id, status, reason) VALUES (?, ?, 'EXCUSED_ABSENCE', 'Ốm')",
                attSessId, stu1Id);

        JsonNode d1 = mapper.readTree(mvc.perform(post("/api/v1/notifications/dispatch-events").with(user(pHt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "eventTypes", List.of("ABSENCE_ALERT", "FEE_DUE"),
                                "classId", class1Id
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        assertThat(d1.get("createdCount").asInt()).isGreaterThanOrEqualTo(4); // 4 kênh cho ph1 (ABSENCE_ALERT) + ph2 (FEE_DUE)

        // Gọi dispatch-events lần 2 -> CHỐNG TRÙNG 100%: createdCount = 0, skippedDuplicateCount > 0
        JsonNode d2 = mapper.readTree(mvc.perform(post("/api/v1/notifications/dispatch-events").with(user(pHt)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of(
                                "eventTypes", List.of("ABSENCE_ALERT", "FEE_DUE"),
                                "classId", class1Id
                        ))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        assertThat(d2.get("createdCount").asInt()).isEqualTo(0);
        assertThat(d2.get("skippedDuplicateCount").asInt()).isGreaterThanOrEqualTo(4);

        // Kiểm tra 4 endpoint gốc /api/v1/notifications vẫn hoạt động & có thông báo IN_APP vừa tạo
        mvc.perform(get("/api/v1/notifications/unread-count").with(user(pPh1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.count").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));
        mvc.perform(get("/api/v1/notifications").with(user(pPh1)))
                .andExpect(status().isOk());

        // Đánh dấu đã đọc trên multichannel_deliveries & kiểm tra /stats
        JsonNode delList = mapper.readTree(mvc.perform(get("/api/v1/notifications/deliveries").with(user(pPh1)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        assertThat(delList.size()).isGreaterThanOrEqualTo(4);
        Long firstDelId = delList.get(0).get("id").asLong();

        mvc.perform(post("/api/v1/notifications/deliveries/" + firstDelId + "/read").with(user(pPh1)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("READ"));

        mvc.perform(get("/api/v1/notifications/stats").param("classId", class1Id.toString()).with(user(pGvcn1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalRead").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        // =====================================================================
        // 5. MAI MINOR FIX #1: "Năm học trước em vắng mấy buổi?" trả chuyên cần năm trước (không trả học bạ!)
        // =====================================================================
        Long priorAtt1 = jdbc.queryForObject("""
                INSERT INTO attendance_sessions(class_id, session_date, session_type, is_locked)
                VALUES (?, DATE '2025-11-10', 'AFTERNOON', true) RETURNING id
                """, Long.class, priorClassId);
        Long priorAtt2 = jdbc.queryForObject("""
                INSERT INTO attendance_sessions(class_id, session_date, session_type, is_locked)
                VALUES (?, DATE '2026-03-14', 'AFTERNOON', true) RETURNING id
                """, Long.class, priorClassId);
        jdbc.update("INSERT INTO attendance_records(session_id, student_id, status, reason) VALUES (?, ?, 'EXCUSED_ABSENCE', 'Khám bệnh')",
                priorAtt1, stu1Id);
        jdbc.update("INSERT INTO attendance_records(session_id, student_id, status, reason) VALUES (?, ?, 'UNEXCUSED_ABSENCE', 'Nghỉ không phép')",
                priorAtt2, stu1Id);

        JsonNode aiAns = mapper.readTree(mvc.perform(post("/api/v1/ai/ask").with(user(pStu1)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("question", "Năm học trước em vắng mấy buổi?"))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data");
        assertThat(aiAns.get("answerMode").asString("")).isEqualTo("PERSONAL_DATA");
        assertThat(aiAns.get("llmUsed").asBoolean()).isFalse();
        assertThat(aiAns.get("answer").asString(""))
                .contains("chuyên cần năm học trước")
                .contains("2 buổi")
                .contains("Nghỉ có phép: **1 buổi**")
                .contains("Nghỉ không phép: **1 buổi**");
    }
}
