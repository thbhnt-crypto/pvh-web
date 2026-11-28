package vn.edu.thptphanvanhon.backend;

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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.account.StudentFamilyExcelService;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.util.*;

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
class M13StudentParentAccountIntegrationTest extends AbstractIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired ObjectMapper mapper;

    private record SchoolFixture(
            String tag,
            Long yearId,
            Long term1Id,
            Long classAId,
            Long classBId,
            Long giaoVuId,
            Long gvcnAId,
            Long gvcnBId) {}

    private UserPrincipal principalOf(Long userId) {
        return UserPrincipal.create(users.findById(userId).orElseThrow());
    }

    private Long createStaff(String prefix, String roleId, String scopeType, String scopeId, String fullName) {
        String uname = prefix + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        Long id = jdbc.queryForObject("""
                INSERT INTO users(username, email, password_hash, full_name, code, phone, status)
                VALUES (?, ?, ?, ?, ?, '0001888999', 'ACTIVE') RETURNING id
                """, Long.class, uname, uname + "@demo.example.test", passwordEncoder.encode("Demo@2026"), fullName, uname.toUpperCase());
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, ?, ?, ?)",
                id, roleId, scopeType, scopeId);
        return id;
    }

    private SchoolFixture setupFixture() {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase(Locale.ROOT);
        jdbc.update("UPDATE academic_years SET is_current = FALSE WHERE is_current = TRUE");
        jdbc.update("UPDATE terms SET is_current = FALSE WHERE is_current = TRUE");

        Long yearId = jdbc.queryForObject("""
                INSERT INTO academic_years(name, start_date, end_date, is_current)
                VALUES (?, DATE '2026-09-05', DATE '2027-05-31', TRUE) RETURNING id
                """, Long.class, "M13-YEAR-" + tag);
        Long term1Id = jdbc.queryForObject("""
                INSERT INTO terms(academic_year_id, name, term_number, start_date, end_date, is_current)
                VALUES (?, 'HK1', 1, DATE '2026-09-05', DATE '2027-01-15', TRUE) RETURNING id
                """, Long.class, yearId);

        Long giaoVuId = createStaff("m13_gvu_" + tag.toLowerCase(Locale.ROOT), "giao_vu", "GLOBAL", "*", "Giáo vụ M13");
        Long gvcnAId = createStaff("m13_gvcna_" + tag.toLowerCase(Locale.ROOT), "teacher", "GLOBAL", "*", "GVCN Lớp A");
        Long gvcnBId = createStaff("m13_gvcnb_" + tag.toLowerCase(Locale.ROOT), "teacher", "GLOBAL", "*", "GVCN Lớp B");

        Long classAId = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, student_count)
                VALUES (?, ?, 10, ?, 40) RETURNING id
                """, Long.class, yearId, "10M" + tag.substring(0, 3), gvcnAId);
        Long classBId = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, student_count)
                VALUES (?, ?, 10, ?, 40) RETURNING id
                """, Long.class, yearId, "10N" + tag.substring(0, 3), gvcnBId);

        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, 'gv_chunhiem', 'CLASS', ?)",
                gvcnAId, String.valueOf(classAId));
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, 'gv_chunhiem', 'CLASS', ?)",
                gvcnBId, String.valueOf(classBId));

        return new SchoolFixture(tag, yearId, term1Id, classAId, classBId, giaoVuId, gvcnAId, gvcnBId);
    }

    private String uniquePhone(int seed) {
        String digits = String.format("%05d", Math.abs(seed + new Random().nextInt(80000)) % 100000);
        return "09000" + digits;
    }

    @Test
    void m13_01_loginByStudentCodePhoneAndLegacyAlias_uniformErrorsAndActivation() throws Exception {
        SchoolFixture f = setupFixture();
        String stuCode = "M13HS" + f.tag();
        String parentPhone = uniquePhone(11111);

        // 1. Giáo vụ creates student + mother family member -> student + parent accounts created (unactivated)
        Map<String, Object> body = Map.ofEntries(
                Map.entry("studentCode", stuCode),
                Map.entry("lastName", "Nguyễn"),
                Map.entry("middleName", "Minh"),
                Map.entry("firstName", "Khôi"),
                Map.entry("dateOfBirth", "2011-05-15"),
                Map.entry("gender", "NAM"),
                Map.entry("ethnicity", "Kinh"),
                Map.entry("address", "Xã Bà Điểm, TP.HCM"),
                Map.entry("academicYearId", f.yearId()),
                Map.entry("classId", f.classAId()),
                Map.entry("mother", Map.of("fullName", "Lê Thị Mai", "phone", parentPhone, "email", "mai." + f.tag().toLowerCase() + "@demo.example.test")),
                Map.entry("sendActivation", true)
        );
        MvcResult createdRes = mvc.perform(post("/api/v1/accounts/students")
                        .with(user(principalOf(f.giaoVuId()))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.studentCode").value(stuCode))
                .andExpect(jsonPath("$.data.loginName").value(stuCode))
                .andExpect(jsonPath("$.data.verifiedGuardianCount").value(1))
                .andReturn();
        Long studentId = mapper.readTree(createdRes.getResponse().getContentAsByteArray()).at("/data/studentId").asLong();
        Long parentUserId = jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, parentPhone);

        // Add legacy demo alias for both accounts to verify backward-compatible login
        String legacyStuAlias = "demo_school_m13stu_" + f.tag().toLowerCase();
        String legacyParAlias = "demo_school_m13par_" + f.tag().toLowerCase();
        jdbc.update("INSERT INTO user_login_aliases(user_id, alias, alias_type) VALUES (?, ?, 'LEGACY_DEMO')", studentId, legacyStuAlias);
        jdbc.update("INSERT INTO user_login_aliases(user_id, alias, alias_type) VALUES (?, ?, 'LEGACY_DEMO')", parentUserId, legacyParAlias);

        // 2. Unactivated account & unknown account return identical 401 INVALID_CREDENTIALS error
        MvcResult unactErr = mvc.perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("username", stuCode, "password", "WrongPass@123"))))
                .andExpect(status().isUnauthorized())
                .andReturn();
        MvcResult unknownErr = mvc.perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("username", "NON_EXISTENT_" + f.tag(), "password", "WrongPass@123"))))
                .andExpect(status().isUnauthorized())
                .andReturn();
        JsonNode unactJson = mapper.readTree(unactErr.getResponse().getContentAsByteArray());
        JsonNode unknownJson = mapper.readTree(unknownErr.getResponse().getContentAsByteArray());
        assertThat(unactJson.get("title").asText()).isEqualTo(unknownJson.get("title").asText());
        assertThat(unactJson.get("detail").asText()).isEqualTo(unknownJson.get("detail").asText());

        // 3. Activate both student & parent accounts using one-time activation code
        String stuCodeAct = jdbc.queryForObject(
                "SELECT short_code FROM account_activation_tokens WHERE user_id = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1",
                String.class, studentId);
        String parCodeAct = jdbc.queryForObject(
                "SELECT short_code FROM account_activation_tokens WHERE user_id = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1",
                String.class, parentUserId);

        mvc.perform(get("/api/v1/auth/activation-info").param("code", stuCodeAct))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(true))
                .andExpect(jsonPath("$.data.loginName").value(stuCode));

        mvc.perform(post("/api/v1/auth/activate").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("code", stuCodeAct, "newPassword", "Student@2026"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.activated").value(true));

        // Reusing the same code fails with 400
        mvc.perform(post("/api/v1/auth/activate").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("code", stuCodeAct, "newPassword", "Student@2026"))))
                .andExpect(status().isBadRequest());

        mvc.perform(post("/api/v1/auth/activate").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("code", parCodeAct, "newPassword", "Parent@2026"))))
                .andExpect(status().isOk());

        // 4. Login by student_code (case-insensitive)
        mvc.perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("username", stuCode.toLowerCase(Locale.ROOT), "password", "Student@2026"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value(stuCode));

        // 5. Login by parent phone (formatted with spaces & +84)
        String spacedPhone = parentPhone.substring(0, 4) + " " + parentPhone.substring(4, 7) + " " + parentPhone.substring(7);
        mvc.perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("identifier", spacedPhone, "password", "Parent@2026"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value(parentPhone));

        // 6. Login by legacy demo_school_* aliases
        mvc.perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("username", legacyStuAlias, "password", "Student@2026"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value(stuCode));

        mvc.perform(post("/api/v1/auth/login").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("username", legacyParAlias, "password", "Parent@2026"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value(parentPhone));
    }

    @Test
    void m13_02_autoLinkVsUnknownPhoneOtpPendingAndGvcnOwnClassOnly() throws Exception {
        SchoolFixture f = setupFixture();
        String stuCodeA = "M13A" + f.tag();
        String familyPhone = uniquePhone(22222);
        String unknownPhone = uniquePhone(33333);

        // Create student in Class A with familyPhone in family record
        mvc.perform(post("/api/v1/accounts/students")
                        .with(user(principalOf(f.giaoVuId()))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of(
                                "studentCode", stuCodeA,
                                "lastName", "Trần",
                                "middleName", "Gia",
                                "firstName", "Huy",
                                "dateOfBirth", "2011-03-20",
                                "gender", "NAM",
                                "academicYearId", f.yearId(),
                                "classId", f.classAId(),
                                "mother", Map.of("fullName", "Phạm Thị Hoa", "phone", familyPhone)
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.verifiedGuardianCount").value(1));

        // Verify familyPhone auto-linked as VERIFIED
        Long autoParentId = jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, familyPhone);
        jdbc.update("UPDATE users SET status = 'ACTIVE', must_change_password = FALSE WHERE id = ?", autoParentId);
        mvc.perform(get("/api/v1/guardians/children").with(user(principalOf(autoParentId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].studentCode").value(stuCodeA));

        // Unknown phone requests simulated OTP
        MvcResult otpRes = mvc.perform(post("/api/v1/auth/parent-register/request-otp").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("phone", unknownPhone))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.simulated").value(true))
                .andExpect(jsonPath("$.data.simulatedOtp").isString())
                .andReturn();
        String otp = mapper.readTree(otpRes.getResponse().getContentAsByteArray()).at("/data/simulatedOtp").asText();

        // Wrong student DOB rejected with uniform 400
        mvc.perform(post("/api/v1/auth/parent-register/verify").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of(
                                "phone", unknownPhone,
                                "otp", otp,
                                "fullName", "Trần Văn Nam",
                                "password", "ParentNew@2026",
                                "studentCode", stuCodeA,
                                "studentDateOfBirth", "2010-01-01",
                                "relationship", "FATHER"
                        ))))
                .andExpect(status().isBadRequest());

        // Correct studentCode + DOB -> account created with PENDING link
        MvcResult regRes = mvc.perform(post("/api/v1/auth/parent-register/verify").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of(
                                "phone", unknownPhone,
                                "otp", otp,
                                "fullName", "Trần Văn Nam",
                                "password", "ParentNew@2026",
                                "studentCode", stuCodeA,
                                "studentDateOfBirth", "2011-03-20",
                                "relationship", "FATHER"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.linkStatus").value("PENDING"))
                .andExpect(jsonPath("$.data.autoVerified").value(false))
                .andReturn();
        Long linkId = mapper.readTree(regRes.getResponse().getContentAsByteArray()).at("/data/linkId").asLong();

        // GVCN of Class B CANNOT see or confirm Class A's pending link -> 403!
        mvc.perform(get("/api/v1/guardians/links").param("status", "PENDING").with(user(principalOf(f.gvcnBId()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(0));

        mvc.perform(post("/api/v1/guardians/verify-link")
                        .with(user(principalOf(f.gvcnBId()))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of(
                                "linkId", linkId,
                                "status", "VERIFIED",
                                "verificationNotes", "Thử duyệt chéo lớp"
                        ))))
                .andExpect(status().isForbidden());

        // GVCN of Class A sees and confirms the pending link -> VERIFIED + audited!
        mvc.perform(get("/api/v1/guardians/links").param("status", "PENDING").with(user(principalOf(f.gvcnAId()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(linkId))
                .andExpect(jsonPath("$.data[0].classId").value(f.classAId()));

        mvc.perform(post("/api/v1/guardians/verify-link")
                        .with(user(principalOf(f.gvcnAId()))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of(
                                "linkId", linkId,
                                "status", "VERIFIED",
                                "verificationNotes", "GVCN lớp A đã xác nhận với gia đình"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("VERIFIED"));

        Integer auditCnt = jdbc.queryForObject(
                "SELECT count(*) FROM audit_logs WHERE action = 'GUARDIAN_LINK_VERIFIED' AND resource_id = ?",
                Integer.class, String.valueOf(linkId));
        assertThat(auditCnt).isGreaterThanOrEqualTo(1);
    }

    @Test
    void m13_03_bulkExcelImport_validSibling_errorFile_idempotentReimport_andHandoverNoPassword() throws Exception {
        SchoolFixture f = setupFixture();
        String sharedPhone = uniquePhone(44444);
        String singlePhone = uniquePhone(55555);
        String c1 = "M13X1" + f.tag();
        String c2 = "M13X2" + f.tag();
        String c3 = "M13X3" + f.tag();

        // 1. Download template succeeds
        mvc.perform(get("/api/v1/accounts/students/excel/template").with(user(principalOf(f.giaoVuId()))))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", org.hamcrest.Matchers.containsString("spreadsheetml")));

        // 2. Invalid workbook (bad phone, bad DOB, duplicate code) -> preview has errors, confirm blocked 400
        byte[] badBytes = buildImportWorkbook(List.of(
                new String[]{c1, "Nguyễn", "Văn", "An", "32/13/2011", "Nam", "Kinh", "HCM", "Nguyễn Văn Ba", "12345", "bad-email", "", "", "", "", "", ""},
                new String[]{c1, "Trần", "Thị", "Bình", "10/05/2011", "Nữ", "Kinh", "HCM", "", "", "", "Lê Thị Cúc", singlePhone, "", "", "", ""}
        ));
        MockMultipartFile badFile = new MockMultipartFile("file", "bad.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", badBytes);
        MvcResult badPrev = mvc.perform(multipart("/api/v1/accounts/students/excel/import/preview")
                        .file(badFile)
                        .param("academicYearId", String.valueOf(f.yearId()))
                        .param("classId", String.valueOf(f.classAId()))
                        .with(user(principalOf(f.giaoVuId()))).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(false))
                .andExpect(jsonPath("$.data.canImport").value(false))
                .andExpect(jsonPath("$.data.errorRowCount").value(2))
                .andReturn();
        String badToken = mapper.readTree(badPrev.getResponse().getContentAsByteArray()).at("/data/previewToken").asText();

        mvc.perform(multipart("/api/v1/accounts/students/excel/import/confirm")
                        .file(badFile)
                        .param("academicYearId", String.valueOf(f.yearId()))
                        .param("classId", String.valueOf(f.classAId()))
                        .param("previewToken", badToken)
                        .with(user(principalOf(f.giaoVuId()))).with(csrf()))
                .andExpect(status().isBadRequest());

        // 3. Valid workbook with a sibling pair (c1 & c2 share mother phone sharedPhone) + c3 single
        byte[] goodBytes = buildImportWorkbook(List.of(
                new String[]{c1, "Lê", "Minh", "Anh", "12/04/2011", "Nam", "Kinh", "Xã Bà Điểm, TP.HCM", "", "", "", "Võ Thị Lan", sharedPhone, "lan." + f.tag().toLowerCase() + "@demo.example.test", "", "", ""},
                new String[]{c2, "Lê", "Ngọc", "Bảo", "18/09/2011", "Nữ", "Kinh", "Xã Bà Điểm, TP.HCM", "", "", "", "Võ Thị Lan", sharedPhone, "lan." + f.tag().toLowerCase() + "@demo.example.test", "", "", ""},
                new String[]{c3, "Đỗ", "Hữu", "Đạt", "05/07/2011", "Nam", "Kinh", "Xã Hóc Môn, TP.HCM", "Đỗ Văn Hùng", singlePhone, "", "", "", "", "", "", ""}
        ));
        MockMultipartFile goodFile = new MockMultipartFile("file", "good.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", goodBytes);

        MvcResult goodPrev = mvc.perform(multipart("/api/v1/accounts/students/excel/import/preview")
                        .file(goodFile)
                        .param("academicYearId", String.valueOf(f.yearId()))
                        .param("classId", String.valueOf(f.classAId()))
                        .with(user(principalOf(f.giaoVuId()))).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(true))
                .andExpect(jsonPath("$.data.canImport").value(true))
                .andExpect(jsonPath("$.data.newStudentsCount").value(3))
                .andExpect(jsonPath("$.data.siblingGroupsDetected").value(1))
                .andReturn();
        String goodToken = mapper.readTree(goodPrev.getResponse().getContentAsByteArray()).at("/data/previewToken").asText();

        // Confirm first import
        mvc.perform(multipart("/api/v1/accounts/students/excel/import/confirm")
                        .file(goodFile)
                        .param("academicYearId", String.valueOf(f.yearId()))
                        .param("classId", String.valueOf(f.classAId()))
                        .param("previewToken", goodToken)
                        .with(user(principalOf(f.giaoVuId()))).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.createdStudents").value(3))
                .andExpect(jsonPath("$.data.createdParentAccounts").value(2))
                .andExpect(jsonPath("$.data.createdLinks").value(3));

        // Sibling parent shares 1 account linked to BOTH c1 & c2
        Long sharedParentId = jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, sharedPhone);
        jdbc.update("UPDATE users SET status = 'ACTIVE', must_change_password = FALSE WHERE id = ?", sharedParentId);
        mvc.perform(get("/api/v1/guardians/children").with(user(principalOf(sharedParentId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2));

        // 4. Re-import same file -> idempotent (0 createdStudents, 3 updatedStudents, 0 createdParentAccounts, 0 createdLinks)
        mvc.perform(multipart("/api/v1/accounts/students/excel/import/confirm")
                        .file(goodFile)
                        .param("academicYearId", String.valueOf(f.yearId()))
                        .param("classId", String.valueOf(f.classAId()))
                        .param("previewToken", goodToken)
                        .with(user(principalOf(f.giaoVuId()))).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.createdStudents").value(0))
                .andExpect(jsonPath("$.data.updatedStudents").value(3))
                .andExpect(jsonPath("$.data.createdParentAccounts").value(0))
                .andExpect(jsonPath("$.data.createdLinks").value(0));

        // 5. Handover export for Class A: GVCN A allowed, GVCN B forbidden 403, ZERO plain-text password
        mvc.perform(get("/api/v1/accounts/classes/{classId}/handover-export", f.classAId())
                        .with(user(principalOf(f.gvcnBId()))))
                .andExpect(status().isForbidden());

        MvcResult handoverRes = mvc.perform(get("/api/v1/accounts/classes/{classId}/handover-export", f.classAId())
                        .with(user(principalOf(f.gvcnAId()))))
                .andExpect(status().isOk())
                .andReturn();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(handoverRes.getResponse().getContentAsByteArray()))) {
            assertThat(wb.getNumberOfSheets()).isEqualTo(2);
            StringBuilder allText = new StringBuilder();
            for (int s = 0; s < wb.getNumberOfSheets(); s++) {
                Sheet sh = wb.getSheetAt(s);
                for (Row r : sh) {
                    r.forEach(cell -> allText.append(cell.toString()).append(' '));
                }
            }
            String dump = allText.toString();
            assertThat(dump).contains(c1, sharedPhone, "KH-", "/kich-hoat-tai-khoan?code=");
            assertThat(dump).doesNotContain("Demo@2026");
        }
    }

    @Test
    void m13_04_parentSeesOnlyOwnChild_strict403OnOtherStudent_andLeaveRequestFlow() throws Exception {
        SchoolFixture f = setupFixture();
        String ownCode = "M13OWN" + f.tag();
        String otherCode = "M13OTH" + f.tag();
        String ownPhone = uniquePhone(66666);
        String otherPhone = uniquePhone(77777);

        MvcResult ownRes = mvc.perform(post("/api/v1/accounts/students")
                        .with(user(principalOf(f.giaoVuId()))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of(
                                "studentCode", ownCode, "lastName", "Nguyễn", "firstName", "Con",
                                "dateOfBirth", "2011-04-10", "gender", "NAM",
                                "academicYearId", f.yearId(), "classId", f.classAId(),
                                "mother", Map.of("fullName", "Mẹ Con", "phone", ownPhone)))))
                .andExpect(status().isCreated()).andReturn();
        Long ownStudentId = mapper.readTree(ownRes.getResponse().getContentAsByteArray()).at("/data/studentId").asLong();

        MvcResult othRes = mvc.perform(post("/api/v1/accounts/students")
                        .with(user(principalOf(f.giaoVuId()))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of(
                                "studentCode", otherCode, "lastName", "Phạm", "firstName", "Khác",
                                "dateOfBirth", "2011-06-12", "gender", "NU",
                                "academicYearId", f.yearId(), "classId", f.classBId(),
                                "mother", Map.of("fullName", "Mẹ Khác", "phone", otherPhone)))))
                .andExpect(status().isCreated()).andReturn();
        Long otherStudentId = mapper.readTree(othRes.getResponse().getContentAsByteArray()).at("/data/studentId").asLong();

        // Activate own parent
        Long ownParentId = jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, ownPhone);
        jdbc.update("UPDATE users SET status = 'ACTIVE', must_change_password = FALSE WHERE id = ?", ownParentId);
        UserPrincipal ownParent = principalOf(ownParentId);

        // Parent CAN see own child overview, grades/results, attendance, timetable, fees
        mvc.perform(get("/api/v1/guardians/children/{id}/overview", ownStudentId).with(user(ownParent)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.child.studentCode").value(ownCode));
        mvc.perform(get("/api/v1/grading/students/{id}/results", ownStudentId).with(user(ownParent)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/attendance-records").param("studentId", String.valueOf(ownStudentId)).with(user(ownParent)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/timetable/me").param("termId", String.valueOf(f.term1Id())).param("studentId", String.valueOf(ownStudentId)).with(user(ownParent)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/fees/me").param("studentId", String.valueOf(ownStudentId)).with(user(ownParent)))
                .andExpect(status().isOk());

        // Parent gets STRICT 403 on OTHER student across ALL endpoints!
        mvc.perform(get("/api/v1/guardians/children/{id}/overview", otherStudentId).with(user(ownParent)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/grading/students/{id}/results", otherStudentId).with(user(ownParent)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/grading/students/{id}/transcript", otherStudentId).with(user(ownParent)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/attendance-records").param("studentId", String.valueOf(otherStudentId)).with(user(ownParent)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/timetable/me").param("termId", String.valueOf(f.term1Id())).param("studentId", String.valueOf(otherStudentId)).with(user(ownParent)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/exam-sessions/me").param("studentId", String.valueOf(otherStudentId)).with(user(ownParent)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/fees/me").param("studentId", String.valueOf(otherStudentId)).with(user(ownParent)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/leave-requests").param("studentId", String.valueOf(otherStudentId)).with(user(ownParent)))
                .andExpect(status().isForbidden());

        // Parent CANNOT submit leave request for other student -> 403
        mvc.perform(post("/api/v1/leave-requests").with(user(ownParent)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of(
                                "studentId", otherStudentId,
                                "requestType", "ABSENCE",
                                "fromDate", "2026-11-30",
                                "toDate", "2026-11-30",
                                "sessionType", "MORNING",
                                "reason", "Thử xin nghỉ hộ học sinh khác"))))
                .andExpect(status().isForbidden());

        // Parent CAN submit leave request for OWN child -> 201, then GVCN of Class A approves it!
        MvcResult leaveRes = mvc.perform(post("/api/v1/leave-requests").with(user(ownParent)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of(
                                "studentId", ownStudentId,
                                "requestType", "ABSENCE",
                                "fromDate", "2026-11-30",
                                "toDate", "2026-11-30",
                                "sessionType", "MORNING",
                                "reason", "Con bị cảm sốt nhẹ, xin nghỉ buổi sáng"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andReturn();
        Long leaveId = mapper.readTree(leaveRes.getResponse().getContentAsByteArray()).at("/data/id").asLong();
        long leaveVersion = mapper.readTree(leaveRes.getResponse().getContentAsByteArray()).at("/data/version").asLong();

        // GVCN Class B cannot approve Class A's leave -> 403
        mvc.perform(put("/api/v1/leave-requests/{id}/review", leaveId).with(user(principalOf(f.gvcnBId()))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("status", "APPROVED", "reviewNotes", "Sai lớp", "version", leaveVersion))))
                .andExpect(status().isForbidden());

        // GVCN Class A approves -> 200 APPROVED
        mvc.perform(put("/api/v1/leave-requests/{id}/review", leaveId).with(user(principalOf(f.gvcnAId()))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsBytes(Map.of("status", "APPROVED", "reviewNotes", "GVCN duyệt đơn nghỉ phép", "version", leaveVersion))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));
    }

    @Test
    void m13_05_sampleWorkbookMatchesPreviewValidation() throws Exception {
        SchoolFixture f = setupFixture();
        java.nio.file.Path samplePath = java.nio.file.Path.of("..", "infra", "scripts", "seed-demo-school", "mau-nhap-hoc-sinh-gia-dinh.xlsx");
        assertThat(samplePath).exists();
        byte[] bytes = java.nio.file.Files.readAllBytes(samplePath);
        MockMultipartFile file = new MockMultipartFile("file", "mau-nhap-hoc-sinh-gia-dinh.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", bytes);

        mvc.perform(multipart("/api/v1/accounts/students/excel/import/preview")
                        .file(file)
                        .param("academicYearId", String.valueOf(f.yearId()))
                        .param("classId", String.valueOf(f.classAId()))
                        .with(user(principalOf(f.giaoVuId()))).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalRows").value(40))
                .andExpect(jsonPath("$.data.validRowCount").value(36))
                .andExpect(jsonPath("$.data.errorRowCount").value(4))
                .andExpect(jsonPath("$.data.siblingGroupsDetected").value(2))
                .andExpect(jsonPath("$.data.valid").value(false))
                .andExpect(jsonPath("$.data.canImport").value(false));
    }

    private static byte[] buildImportWorkbook(List<String[]> dataRows) throws Exception {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet(StudentFamilyExcelService.SHEET_NAME);
            String[] headers = {
                    "Mã học sinh", "Họ", "Tên đệm", "Tên", "Ngày sinh", "Giới tính", "Dân tộc", "Địa chỉ",
                    "Họ tên cha", "SĐT cha", "Email cha", "Họ tên mẹ", "SĐT mẹ", "Email mẹ",
                    "Người giám hộ khác - Họ tên", "Người giám hộ khác - SĐT", "Người giám hộ khác - Email"
            };
            Row h = sheet.createRow(4);
            for (int c = 0; c < headers.length; c++) h.createCell(c).setCellValue(headers[c]);
            int rIdx = 5;
            for (String[] rowVals : dataRows) {
                Row r = sheet.createRow(rIdx++);
                for (int c = 0; c < rowVals.length; c++) r.createCell(c).setCellValue(rowVals[c]);
            }
            wb.write(out);
            return out.toByteArray();
        }
    }
}
