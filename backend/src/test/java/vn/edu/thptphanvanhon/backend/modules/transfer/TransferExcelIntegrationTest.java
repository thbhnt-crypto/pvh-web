package vn.edu.thptphanvanhon.backend.modules.transfer;

import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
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
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@EnabledIfSystemProperty(named = "liveIntegration", matches = "true")
@SpringBootTest(properties = "app.portal.news-sync.enabled=false")
@AutoConfigureMockMvc
@Transactional
class TransferExcelIntegrationTest extends AbstractIntegrationTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;

    private UserPrincipal principalOf(Long userId) {
        return UserPrincipal.create(users.findById(userId).orElseThrow());
    }

    private Long createUserWithGrant(String prefix, String roleId, String scopeType, String scopeId) {
        String uname = prefix + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        Long id = jdbc.queryForObject("""
                INSERT INTO users(username, email, password_hash, full_name, code, status)
                VALUES (?, ?, 'hash', ?, ?, 'ACTIVE') RETURNING id
                """, Long.class, uname, uname + "@demo.example.test", "Test " + prefix, uname.toUpperCase());
        jdbc.update("INSERT INTO user_role_scopes(user_id, role_id, scope_type, scope_id) VALUES (?, ?, ?, ?)",
                id, roleId, scopeType, scopeId);
        return id;
    }

    @Test
    void gradebookAndClassSummaryExcelRoundTripValidationLocksAndRbac() throws Exception {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6);
        Long yearId = jdbc.queryForObject(
                "INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2026-09-05','2027-05-31',false) RETURNING id",
                Long.class, "M7-Y-" + tag);
        Long hk1 = jdbc.queryForObject(
                "INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK1',1,'2026-09-05','2027-01-15') RETURNING id",
                Long.class, yearId);
        Long hk2 = jdbc.queryForObject(
                "INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK2',2,'2027-01-16','2027-05-31') RETURNING id",
                Long.class, yearId);

        Long htId = createUserWithGrant("m7_ht", "hieu_truong", "GLOBAL", "*");
        Long gvuId = createUserWithGrant("m7_gvu", "giao_vu", "GLOBAL", "*");
        Long admId = createUserWithGrant("m7_adm", "admin", "GLOBAL", "*");
        Long gvcnId = createUserWithGrant("m7_gvcn", "gv_chunhiem", "GLOBAL", "*");
        Long gvToanId = createUserWithGrant("m7_gvtoan", "gv_bomon", "SUBJECT", "TOAN");
        Long gvTdId = createUserWithGrant("m7_gvtd", "gv_bomon", "SUBJECT", "THE_DUC");
        Long gvOtherId = createUserWithGrant("m7_gvother", "gv_bomon", "SUBJECT", "VAN");

        Long classId = jdbc.queryForObject(
                "INSERT INTO classes(academic_year_id,name,grade_level,homeroom_teacher_id) VALUES (?,'10A1',10,?) RETURNING id",
                Long.class, yearId, gvcnId);
        Long otherClassId = jdbc.queryForObject(
                "INSERT INTO classes(academic_year_id,name,grade_level) VALUES (?,'10A2',10) RETURNING id",
                Long.class, yearId);

        Long s1 = createUserWithGrant("m7_hs1", "student", "SELF", "self");
        Long s2 = createUserWithGrant("m7_hs2", "student", "SELF", "self");
        String code1 = "M7HS1" + tag.toUpperCase();
        String code2 = "M7HS2" + tag.toUpperCase();
        jdbc.update("INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year,first_name,last_name) VALUES (?,?, '2010-03-10','NAM',2026,'An','Nguyễn'),(?,?,'2010-06-20','NU',2026,'Bình','Trần')",
                s1, code1, s2, code2);
        jdbc.update("INSERT INTO enrollments(student_id,class_id,academic_year_id,status) VALUES (?,?,?,'STUDYING'),(?,?,?,'STUDYING')",
                s1, classId, yearId, s2, classId, yearId);

        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,'TOAN',?),(?,?,?,'THE_DUC',?)",
                yearId, hk1, classId, gvToanId, yearId, hk1, classId, gvTdId);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,'TOAN',?),(?,?,?,'THE_DUC',?)",
                yearId, hk2, classId, gvToanId, yearId, hk2, classId, gvTdId);

        UserPrincipal pHt = principalOf(htId);
        UserPrincipal pGvu = principalOf(gvuId);
        UserPrincipal pAdm = principalOf(admId);
        UserPrincipal pGvcn = principalOf(gvcnId);
        UserPrincipal pGvToan = principalOf(gvToanId);
        UserPrincipal pGvTd = principalOf(gvTdId);
        UserPrincipal pGvOther = principalOf(gvOtherId);
        UserPrincipal pStu1 = principalOf(s1);

        // 1. RBAC: GV không dạy lớp/môn, học sinh, admin kỹ thuật -> 403
        for (UserPrincipal denied : List.of(pGvOther, pStu1, pAdm)) {
            mvc.perform(get("/api/v1/grading/gradebooks/{c}/TOAN/export", classId).param("termId", hk1.toString()).with(user(denied)))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/grading/gradebooks/{c}/TOAN/template", classId).param("termId", hk1.toString()).with(user(denied)))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/grading/classes/{c}/results/export", classId).param("scope", "HK1").with(user(denied)))
                    .andExpect(status().isForbidden());
        }

        // 2. Tải template trên sổ điểm chưa khởi tạo -> mở bằng XSSFWorkbook kiểm cấu trúc
        MvcResult tplRes = mvc.perform(get("/api/v1/grading/gradebooks/{c}/TOAN/template", classId)
                        .param("termId", hk1.toString()).with(user(pGvToan)))
                .andExpect(status().isOk())
                .andExpect(content().contentType(XLSX_MIME))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.containsString("mau-nhap-diem-10a1-toan-hk1-")))
                .andReturn();
        byte[] tplBytes = tplRes.getResponse().getContentAsByteArray();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(tplBytes))) {
            Sheet sh = wb.getSheet("So diem");
            assertThat(sh).isNotNull();
            assertThat(sh.getRow(6).getCell(1).getStringCellValue()).isEqualTo("Mã HS");
            assertThat(sh.getRow(7).getCell(1).getStringCellValue()).isEqualTo(code1);
            assertThat(sh.getRow(8).getCell(1).getStringCellValue()).isEqualTo(code2);
        }

        // 3. Khởi tạo sổ TOAN & lưu điểm có cả V (P) + thi bù GK (L2) + V (K) kèm lý do riêng
        String initBody = "{\"termId\":" + hk1 + "}";
        String initJson = mvc.perform(post("/api/v1/grading/gradebooks/{c}/TOAN/initialize", classId)
                        .with(user(pGvToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(initBody))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode cols = JSON.readTree(initJson).get("data").get("columns");
        List<Long> txIds = new ArrayList<>();
        long gkId = 0, ckId = 0;
        for (JsonNode col : cols) {
            String kind = col.get("kind").asText();
            if ("TX".equals(kind)) txIds.add(col.get("assessmentId").asLong());
            if ("MIDTERM".equals(kind)) gkId = col.get("assessmentId").asLong();
            if ("FINAL".equals(kind)) ckId = col.get("assessmentId").asLong();
        }

        StringBuilder cellsJson = new StringBuilder();
        for (Long txId : txIds) {
            cellsJson.append("{\"studentId\":").append(s1).append(",\"assessmentId\":").append(txId).append(",\"attempt\":1,\"value\":8.0},");
            cellsJson.append("{\"studentId\":").append(s2).append(",\"assessmentId\":").append(txId).append(",\"attempt\":1,\"value\":7.5},");
        }
        // s1: GK L1 EXCUSED + GK L2 = 8.5, CK L1 = 9.0
        cellsJson.append("{\"studentId\":").append(s1).append(",\"assessmentId\":").append(gkId)
                .append(",\"attempt\":1,\"absenceType\":\"EXCUSED\",\"absenceReason\":\"Nằm viện có giấy xác nhận\"},");
        cellsJson.append("{\"studentId\":").append(s1).append(",\"assessmentId\":").append(gkId)
                .append(",\"attempt\":2,\"value\":8.5},");
        cellsJson.append("{\"studentId\":").append(s1).append(",\"assessmentId\":").append(ckId)
                .append(",\"attempt\":1,\"value\":9.0},");
        // s2: GK L1 = 7.0, CK L1 UNEXCUSED (0.0)
        cellsJson.append("{\"studentId\":").append(s2).append(",\"assessmentId\":").append(gkId)
                .append(",\"attempt\":1,\"value\":7.0},");
        cellsJson.append("{\"studentId\":").append(s2).append(",\"assessmentId\":").append(ckId)
                .append(",\"attempt\":1,\"absenceType\":\"UNEXCUSED\",\"absenceReason\":\"Bỏ thi cuối kỳ\"}");

        mvc.perform(put("/api/v1/grading/gradebooks/{c}/TOAN/scores", classId)
                        .with(user(pGvToan)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + hk1 + ",\"version\":0,\"scores\":[" + cellsJson + "]}"))
                .andExpect(status().isOk());

        // 4. Xuất sổ điểm ra Excel (cả GVCN, Giáo vụ, Hiệu trưởng đều xuất được) & mở kiểm tra nội dung
        mvc.perform(get("/api/v1/grading/gradebooks/{c}/TOAN/export", classId).param("termId", hk1.toString()).with(user(pGvcn)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/grading/gradebooks/{c}/TOAN/export", classId).param("termId", hk1.toString()).with(user(pHt)))
                .andExpect(status().isOk());

        byte[] exportedBytes = mvc.perform(get("/api/v1/grading/gradebooks/{c}/TOAN/export", classId)
                        .param("termId", hk1.toString()).with(user(pGvToan)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.containsString("so-diem-10a1-toan-hk1-")))
                .andReturn().getResponse().getContentAsByteArray();

        int gkL1ColIdx = -1, gkL2ColIdx = -1, ckL1ColIdx = -1, avgColIdx = -1;
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(exportedBytes))) {
            Sheet sh = wb.getSheet("So diem");
            assertThat(sh).isNotNull();
            Row header = sh.getRow(6);
            for (int c = 0; c < header.getLastCellNum(); c++) {
                String h = header.getCell(c).getStringCellValue();
                if ("GK (L1)".equals(h)) gkL1ColIdx = c;
                if ("GK (L2)".equals(h)) gkL2ColIdx = c;
                if ("CK (L1)".equals(h)) ckL1ColIdx = c;
                if ("ĐTBmhk".equals(h)) avgColIdx = c;
            }
            assertThat(gkL1ColIdx).isGreaterThan(2);
            assertThat(sh.getRow(7).getCell(gkL1ColIdx).getStringCellValue()).isEqualTo("V (P)");
            assertThat(sh.getRow(7).getCell(gkL2ColIdx).getNumericCellValue()).isEqualTo(8.5);
            assertThat(sh.getRow(8).getCell(ckL1ColIdx).getStringCellValue()).isEqualTo("V (K)");
            assertThat(sh.getRow(7).getCell(avgColIdx).getNumericCellValue()).isGreaterThan(8.0);
        }

        // GVCN không được quyền nhập điểm của GV bộ môn -> 403
        MockMultipartFile exactExportedFile = new MockMultipartFile("file", "so-diem.xlsx", XLSX_MIME, exportedBytes);
        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/preview", classId)
                        .file(exactExportedFile).param("termId", hk1.toString())
                        .with(user(pGvcn)).with(csrf()))
                .andExpect(status().isForbidden());

        // 5. KHỨ HỒI (Round-trip): Xuất -> Xem trước -> Xác nhận nhập lại cùng tệp không đổi bất kỳ dữ liệu hay absenceReason nào!
        String rtPreviewStr = mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/preview", classId)
                        .file(exactExportedFile).param("termId", hk1.toString())
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(true))
                .andExpect(jsonPath("$.data.canImport").value(true))
                .andExpect(jsonPath("$.data.changedCellCount").value(0))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode rtPreview = JSON.readTree(rtPreviewStr).get("data");
        String rtToken = rtPreview.get("previewToken").asText();
        long verBeforeRt = rtPreview.get("version").asLong();

        // Gửi sai previewToken -> 400 PREVIEW_MISMATCH
        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/confirm", classId)
                        .file(exactExportedFile)
                        .param("termId", hk1.toString())
                        .param("version", Long.toString(verBeforeRt))
                        .param("previewToken", "wrong-token-123")
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PREVIEW_MISMATCH"));

        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/confirm", classId)
                        .file(exactExportedFile)
                        .param("termId", hk1.toString())
                        .param("version", Long.toString(verBeforeRt))
                        .param("previewToken", rtToken)
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.updatedCells").value(0))
                .andExpect(jsonPath("$.data.importedRows").value(2));

        String preservedReason = jdbc.queryForObject(
                "SELECT absence_reason FROM scores WHERE assessment_id = ? AND student_id = ? AND attempt = 1",
                String.class, gkId, s1);
        assertThat(preservedReason).isEqualTo("Nằm viện có giấy xác nhận");

        // 6. Tệp hỏng & tệp thiếu cột & tệp có lỗi dòng (ngoài 0-10, quá 1 chữ số thập phân, thi bù khi L1 không vắng phép, HS lạ) -> tất cả-hoặc-không-gì
        MockMultipartFile corruptFile = new MockMultipartFile("file", "bad.xlsx", XLSX_MIME, "not-a-zip".getBytes(StandardCharsets.UTF_8));
        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/preview", classId)
                        .file(corruptFile).param("termId", hk1.toString())
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EXCEL_FILE"));

        byte[] missingColBytes;
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet sh = wb.createSheet("So diem");
            Row r = sh.createRow(0);
            r.createCell(0).setCellValue("Mã HS");
            r.createCell(1).setCellValue("TX1");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            missingColBytes = out.toByteArray();
        }
        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/preview", classId)
                        .file(new MockMultipartFile("file", "missing.xlsx", XLSX_MIME, missingColBytes))
                        .param("termId", hk1.toString())
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MISSING_REQUIRED_COLUMNS"));

        // Tạo bản Excel có dòng 1 hợp lệ (đổi TX1 -> 9.5) nhưng dòng 2 vi phạm (TX1 = 11.2, TX2 = 8.25, GK L2 = 7.5 khi GK L1 = 7.0) + dòng 3 HS ngoài lớp
        byte[] badRowsBytes;
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(exportedBytes))) {
            Sheet sh = wb.getSheet("So diem");
            sh.getRow(7).getCell(3).setCellValue(9.5); // s1 TX1 valid change
            sh.getRow(8).getCell(3).setCellValue(11.2); // > 10
            sh.getRow(8).getCell(4).setCellValue(8.25); // > 1 decimal
            sh.getRow(8).getCell(gkL2ColIdx).setCellValue(7.5); // L2 when L1 = 7.0 (not V (P))
            Row r9 = sh.createRow(9);
            r9.createCell(0).setCellValue(3);
            r9.createCell(1).setCellValue("HS-NGOAI-LOP");
            r9.createCell(2).setCellValue("Học Sinh Lạ");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            badRowsBytes = out.toByteArray();
        }
        MockMultipartFile badRowsFile = new MockMultipartFile("file", "bad-rows.xlsx", XLSX_MIME, badRowsBytes);
        String badPreviewStr = mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/preview", classId)
                        .file(badRowsFile).param("termId", hk1.toString())
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(false))
                .andExpect(jsonPath("$.data.canImport").value(false))
                .andExpect(jsonPath("$.data.errorRowCount").value(2))
                .andExpect(jsonPath("$.data.rows[1].rowNumber").value(9))
                .andExpect(jsonPath("$.data.rows[2].rowNumber").value(10))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode badPreview = JSON.readTree(badPreviewStr).get("data");
        assertThat(badPreview.get("rows").get(1).get("errors").toString())
                .contains("0–10")
                .contains("1 chữ số thập phân")
                .contains("vắng có phép V (P)");
        assertThat(badPreview.get("rows").get(2).get("errors").toString())
                .contains("không thuộc lớp");

        // Cố tình confirm file lỗi -> 422 IMPORT_VALIDATION_FAILED và điểm TX1 của s1 vẫn giữ 8.0 (All-or-Nothing)
        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/confirm", classId)
                        .file(badRowsFile)
                        .param("termId", hk1.toString())
                        .param("version", Long.toString(badPreview.get("version").asLong()))
                        .param("previewToken", badPreview.get("previewToken").asText())
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("IMPORT_VALIDATION_FAILED"));

        Double s1Tx1Still = jdbc.queryForObject(
                "SELECT value::float8 FROM scores WHERE assessment_id = ? AND student_id = ? AND attempt = 1",
                Double.class, txIds.getFirst(), s1);
        assertThat(s1Tx1Still).isEqualTo(8.0);

        // Kiểm tra tệp của lớp 10A1 đem sang lớp 10A2 -> preview báo lỗi sai lớp
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,'TOAN',?)",
                yearId, hk1, otherClassId, gvToanId);
        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/preview", otherClassId)
                        .file(exactExportedFile).param("termId", hk1.toString())
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.canImport").value(false))
                .andExpect(jsonPath("$.data.fileErrors[0]").exists());

        // 7. Sửa đúng 1 ô TX1 của s1 lên 9.5 -> kiểm tra 409 STALE_VERSION rồi nhập thành công + khóa sổ chặn nhập (409 GRADEBOOK_LOCKED)
        byte[] editedValidBytes;
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(exportedBytes))) {
            wb.getSheet("So diem").getRow(7).getCell(3).setCellValue(9.5);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            editedValidBytes = out.toByteArray();
        }
        MockMultipartFile editedFile = new MockMultipartFile("file", "edited.xlsx", XLSX_MIME, editedValidBytes);
        String okPrevStr = mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/preview", classId)
                        .file(editedFile).param("termId", hk1.toString())
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.canImport").value(true))
                .andExpect(jsonPath("$.data.changedCellCount").value(1))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode okPrev = JSON.readTree(okPrevStr).get("data");
        long curVer = okPrev.get("version").asLong();
        String okToken = okPrev.get("previewToken").asText();

        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/confirm", classId)
                        .file(editedFile)
                        .param("termId", hk1.toString())
                        .param("version", Long.toString(curVer + 99))
                        .param("previewToken", okToken)
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STALE_VERSION"));

        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/confirm", classId)
                        .file(editedFile)
                        .param("termId", hk1.toString())
                        .param("version", Long.toString(curVer))
                        .param("previewToken", okToken)
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.updatedCells").value(1));

        Double s1Tx1After = jdbc.queryForObject(
                "SELECT value::float8 FROM scores WHERE assessment_id = ? AND student_id = ? AND attempt = 1",
                Double.class, txIds.getFirst(), s1);
        assertThat(s1Tx1After).isEqualTo(9.5);

        // Khóa sổ bằng Giáo vụ -> thử nhập lại từ Excel -> 409 GRADEBOOK_LOCKED
        long verToLock = curVer + 1;
        mvc.perform(put("/api/v1/grading/gradebooks/{c}/TOAN/status", classId)
                        .with(user(pGvu)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"termId\":" + hk1 + ",\"version\":" + verToLock + ",\"action\":\"LOCK\"}"))
                .andExpect(status().isOk());

        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/preview", classId)
                        .file(editedFile).param("termId", hk1.toString())
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.canImport").value(false));

        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/TOAN/import/confirm", classId)
                        .file(editedFile)
                        .param("termId", hk1.toString())
                        .param("version", Long.toString(verToLock + 1))
                        .param("previewToken", okToken)
                        .with(user(pGvToan)).with(csrf()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("GRADEBOOK_LOCKED"));

        // 8. Nhập môn nhận xét THE_DUC từ template + Xuất bảng tổng kết lớp HK1 & Cả năm -> đọc bằng XSSFWorkbook
        byte[] tdTpl = mvc.perform(get("/api/v1/grading/gradebooks/{c}/THE_DUC/template", classId)
                        .param("termId", hk1.toString()).with(user(pGvTd)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        byte[] tdFilled;
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(tdTpl))) {
            Sheet sh = wb.getSheet("So diem");
            // THE_DUC columns: STT(0), Mã HS(1), Họ tên(2), TX1(3), TX2(4), GK L1(5), GK L2(6), CK L1(7), CK L2(8)
            for (int r : new int[]{7, 8}) {
                sh.getRow(r).getCell(3).setCellValue("Đ");
                sh.getRow(r).getCell(4).setCellValue("Đ");
                sh.getRow(r).getCell(5).setCellValue("Đ");
                sh.getRow(r).getCell(7).setCellValue(r == 7 ? "Đ" : "CĐ");
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            tdFilled = out.toByteArray();
        }
        MockMultipartFile tdFile = new MockMultipartFile("file", "the-duc.xlsx", XLSX_MIME, tdFilled);
        String tdPrev = mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/THE_DUC/import/preview", classId)
                        .file(tdFile).param("termId", hk1.toString())
                        .with(user(pGvTd)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.canImport").value(true))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        String tdToken = JSON.readTree(tdPrev).get("data").get("previewToken").asText();
        mvc.perform(multipart("/api/v1/grading/gradebooks/{c}/THE_DUC/import/confirm", classId)
                        .file(tdFile).param("termId", hk1.toString())
                        .param("version", "0").param("previewToken", tdToken)
                        .with(user(pGvTd)).with(csrf()))
                .andExpect(status().isOk());

        byte[] hk1SummaryBytes = mvc.perform(get("/api/v1/grading/classes/{c}/results/export", classId)
                        .param("scope", "HK1").with(user(pGvcn)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.containsString("tong-ket-lop-10a1-hk1-")))
                .andReturn().getResponse().getContentAsByteArray();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(hk1SummaryBytes))) {
            Sheet sh = wb.getSheet("Tong ket HK1");
            assertThat(sh).isNotNull();
            assertThat(sh.getRow(5).getCell(1).getStringCellValue()).isEqualTo(code1);
        }

        byte[] yearSummaryBytes = mvc.perform(get("/api/v1/grading/classes/{c}/results/export", classId)
                        .param("scope", "YEAR").with(user(pGvu)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.containsString("tong-ket-lop-10a1-ca-nam-")))
                .andReturn().getResponse().getContentAsByteArray();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(yearSummaryBytes))) {
            Sheet sh = wb.getSheet("Tong ket ca nam");
            assertThat(sh).isNotNull();
            boolean hasPromoHeader = false;
            Row h = sh.getRow(4);
            for (int c = 0; c < h.getLastCellNum(); c++) {
                if ("Kết quả xét lên lớp".equals(h.getCell(c).getStringCellValue())) {
                    hasPromoHeader = true;
                }
            }
            assertThat(hasPromoHeader).isTrue();
        }
    }

    @Test
    void timetableExcelExportModesAndDraftVsPublishedPermissions() throws Exception {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6);
        Long yearId = jdbc.queryForObject(
                "INSERT INTO academic_years(name,start_date,end_date,is_current) VALUES (?,'2026-09-05','2027-05-31',false) RETURNING id",
                Long.class, "M7-TKB-" + tag);
        Long termId = jdbc.queryForObject(
                "INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date) VALUES (?,'HK1',1,'2026-09-05','2027-01-15') RETURNING id",
                Long.class, yearId);

        Long gvuId = createUserWithGrant("tkb_gvu", "giao_vu", "GLOBAL", "*");
        Long htId = createUserWithGrant("tkb_ht", "hieu_truong", "GLOBAL", "*");
        Long gv1Id = createUserWithGrant("tkb_gv1", "gv_bomon", "SUBJECT", "TOAN");
        Long gv2Id = createUserWithGrant("tkb_gv2", "gv_bomon", "SUBJECT", "VAN");
        Long stuId = createUserWithGrant("tkb_hs", "student", "SELF", "self");

        Long roomId = jdbc.queryForObject(
                "INSERT INTO rooms(code,name,type,capacity) VALUES (?, 'Phòng A101', 'CLASSROOM', 50) RETURNING id",
                Long.class, "R-" + tag);
        Long c1 = jdbc.queryForObject(
                "INSERT INTO classes(academic_year_id,name,grade_level,session,room_id,homeroom_teacher_id) VALUES (?,'10A1',10,'MORNING',?,?) RETURNING id",
                Long.class, yearId, roomId, gv1Id);
        Long c2 = jdbc.queryForObject(
                "INSERT INTO classes(academic_year_id,name,grade_level,session,room_id,homeroom_teacher_id) VALUES (?,'10A2',10,'MORNING',?,?) RETURNING id",
                Long.class, yearId, roomId, gv2Id);

        jdbc.update("INSERT INTO teaching_assignments(academic_year_id,term_id,class_id,subject_id,teacher_id) VALUES (?,?,?,'TOAN',?),(?,?,?,'VAN',?)",
                yearId, termId, c1, gv1Id, yearId, termId, c2, gv2Id);

        Long draftVer = jdbc.queryForObject(
                "INSERT INTO timetable_versions(term_id,name,status,generator_seed,version,violation_count) VALUES (?,'Nháp TKB','DRAFT',1,0,0) RETURNING id",
                Long.class, termId);
        Long pubVer = jdbc.queryForObject(
                "INSERT INTO timetable_versions(term_id,name,status,generator_seed,version,violation_count,published_at) VALUES (?,'Chính thức HK1','PUBLISHED',2,1,0,now()) RETURNING id",
                Long.class, termId);

        for (Long vId : List.of(draftVer, pubVer)) {
            jdbc.update("""
                    INSERT INTO timetable_entries(version_id,class_id,day_of_week,session,period_no,subject_id,teacher_id,room_id,kind,is_locked)
                    VALUES (?, ?, 1, 'MORNING', 1, 'TOAN', NULL, ?, 'SALUTE', true),
                           (?, ?, 1, 'MORNING', 2, 'TOAN', ?, ?, 'LESSON', false),
                           (?, ?, 2, 'MORNING', 1, 'VAN', ?, ?, 'LESSON', false)
                    """, vId, c1, roomId, vId, c1, gv1Id, roomId, vId, c2, gv2Id, roomId);
        }

        UserPrincipal pGvu = principalOf(gvuId);
        UserPrincipal pHt = principalOf(htId);
        UserPrincipal pGv1 = principalOf(gv1Id);
        UserPrincipal pStu = principalOf(stuId);

        // Bản DRAFT: Giáo vụ & Hiệu trưởng xuất được; GV & HS -> 403
        mvc.perform(get("/api/v1/timetable/versions/{v}/export", draftVer).param("mode", "CLASS").with(user(pGvu)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/timetable/versions/{v}/export", draftVer).param("mode", "SCHOOL").with(user(pHt)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/timetable/versions/{v}/export", draftVer).param("mode", "CLASS").with(user(pGv1)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/timetable/versions/{v}/export", draftVer).param("mode", "CLASS").with(user(pStu)))
                .andExpect(status().isForbidden());

        // Bản PUBLISHED: HS -> 403; GV1 xuất được TEACHER của mình, CLASS 10A1, SCHOOL; bị chặn nếu đòi xuất TEACHER của GV2 hoặc CLASS 10A2
        mvc.perform(get("/api/v1/timetable/versions/{v}/export", pubVer).param("mode", "CLASS").with(user(pStu)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/timetable/versions/{v}/export", pubVer)
                        .param("mode", "TEACHER").param("teacherId", gv2Id.toString()).with(user(pGv1)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/timetable/versions/{v}/export", pubVer)
                        .param("mode", "CLASS").param("classId", c2.toString()).with(user(pGv1)))
                .andExpect(status().isForbidden());

        byte[] classXlsx = mvc.perform(get("/api/v1/timetable/export")
                        .param("termId", termId.toString()).param("mode", "CLASS").with(user(pGvu)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(classXlsx))) {
            Sheet s10A1 = wb.getSheet("10A1");
            assertThat(s10A1).isNotNull();
            assertThat(s10A1.getRow(5).getCell(3).getStringCellValue()).isEqualTo("Chào cờ");
            assertThat(s10A1.getRow(6).getCell(3).getStringCellValue()).contains("Toán");
        }

        byte[] teacherXlsx = mvc.perform(get("/api/v1/timetable/versions/{v}/export", pubVer)
                        .param("mode", "TEACHER").with(user(pGv1)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(teacherXlsx))) {
            assertThat(wb.getSheet("Tong hop GV")).isNotNull();
            assertThat(wb.getNumberOfSheets()).isEqualTo(2);
        }

        byte[] schoolXlsx = mvc.perform(get("/api/v1/timetable/versions/{v}/export", pubVer)
                        .param("mode", "SCHOOL").with(user(pGvu)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(schoolXlsx))) {
            Sheet sh = wb.getSheet("Toan truong");
            assertThat(sh).isNotNull();
            assertThat(sh.getRow(4).getCell(4).getStringCellValue()).isEqualTo("10A1");
            assertThat(sh.getRow(4).getCell(5).getStringCellValue()).isEqualTo("10A2");
        }
    }

    @Test
    void libraryExcelTemplateImportDeduplicationOverdueAndStatistics() throws Exception {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6);
        Long libId = createUserWithGrant("lib_tt", "thu_thu", "GLOBAL", "*");
        Long htId = createUserWithGrant("lib_ht", "hieu_truong", "GLOBAL", "*");
        Long gvuId = createUserWithGrant("lib_gvu", "giao_vu", "GLOBAL", "*");
        Long stuId = createUserWithGrant("lib_hs", "student", "SELF", "self");
        jdbc.update("INSERT INTO students(id,student_code,date_of_birth,gender,enrollment_year) VALUES (?,?,'2009-05-05','NAM',2025)",
                stuId, "LIBHS-" + tag);

        UserPrincipal pLib = principalOf(libId);
        UserPrincipal pHt = principalOf(htId);
        UserPrincipal pGvu = principalOf(gvuId);
        UserPrincipal pStu = principalOf(stuId);

        // 1. Phân quyền: Giáo vụ & Học sinh bị chặn 403 trên cả 5 API thư viện Excel
        for (UserPrincipal denied : List.of(pGvu, pStu)) {
            mvc.perform(get("/api/v1/library/excel/books/template").with(user(denied)))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/library/excel/overdue/export").with(user(denied)))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/library/excel/statistics/export").with(user(denied)))
                    .andExpect(status().isForbidden());
        }

        // 2. Tải template danh mục sách giấy -> mở bằng XSSFWorkbook
        byte[] tplBytes = mvc.perform(get("/api/v1/library/excel/books/template").with(user(pLib)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.containsString("mau-nhap-sach-thu-vien-")))
                .andReturn().getResponse().getContentAsByteArray();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(tplBytes))) {
            assertThat(wb.getSheet("Danh muc sach")).isNotNull();
            assertThat(wb.getSheet("Huong dan & Vi du")).isNotNull();
        }

        // Tạo sẵn 1 đầu sách hiện có trong kho để test ADD_COPIES khi trùng ISBN
        String existingIsbn = "978-604-0-" + tag.substring(0, 4) + "-9";
        Long existingTitleId = jdbc.queryForObject("""
                INSERT INTO book_titles(isbn, title, authors, publisher, publish_year, category, subject_id, grade)
                VALUES (?, 'Sách Toán Đã Có', 'Tác Giả Cũ', 'NXB GD', 2024, 'SGK', 'TOAN', 10) RETURNING id
                """, Long.class, existingIsbn);
        jdbc.update("INSERT INTO book_copies(title_id, barcode, source, condition, status) VALUES (?, ?, 'MUA', 'GOOD', 'AVAILABLE')",
                existingTitleId, String.format("TVB-%04d-001", existingTitleId));

        // 3. Test file lỗi (trùng ISBN trong cùng file + số bản âm) -> 422 và 0 bản sách được tạo (All-or-Nothing)
        byte[] invalidBooksBytes;
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(tplBytes))) {
            Sheet sh = wb.getSheet("Danh muc sach");
            Row r1 = sh.createRow(6);
            r1.createCell(0).setCellValue(1);
            r1.createCell(1).setCellValue("Sách Mới A " + tag);
            r1.createCell(2).setCellValue("Tác Giả A");
            r1.createCell(5).setCellValue("978-604-99-1111-1");
            r1.createCell(6).setCellValue("THAM_KHAO");
            r1.createCell(10).setCellValue(2);

            Row r2 = sh.createRow(7);
            r2.createCell(0).setCellValue(2);
            r2.createCell(1).setCellValue("Sách Trùng ISBN Trong File");
            r2.createCell(5).setCellValue("978-604-99-1111-1");
            r2.createCell(6).setCellValue("VAN_HOC");
            r2.createCell(10).setCellValue(0); // invalid copiesCount < 1

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            invalidBooksBytes = out.toByteArray();
        }
        MockMultipartFile invalidBooksFile = new MockMultipartFile("file", "invalid-books.xlsx", XLSX_MIME, invalidBooksBytes);
        String invPrevStr = mvc.perform(multipart("/api/v1/library/excel/books/import/preview")
                        .file(invalidBooksFile).with(user(pLib)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.canImport").value(false))
                .andExpect(jsonPath("$.data.errorRowCount").value(1))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        String invToken = JSON.readTree(invPrevStr).get("data").get("previewToken").asText();

        mvc.perform(multipart("/api/v1/library/excel/books/import/confirm")
                        .file(invalidBooksFile).param("previewToken", invToken)
                        .with(user(pLib)).with(csrf()))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("IMPORT_VALIDATION_FAILED"));

        Integer countAfterInvalid = jdbc.queryForObject(
                "SELECT count(*) FROM book_titles WHERE title = ?", Integer.class, "Sách Mới A " + tag);
        assertThat(countAfterInvalid).isZero();

        // 4. File hợp lệ: 1 đầu sách mới (CREATE_TITLE, 3 bản) + 1 đầu sách trùng ISBN kho (ADD_COPIES, 2 bản)
        byte[] validBooksBytes;
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(tplBytes))) {
            Sheet sh = wb.getSheet("Danh muc sach");
            Row r1 = sh.createRow(6);
            r1.createCell(0).setCellValue(1);
            r1.createCell(1).setCellValue("Chuyên Đề Vật Lý 12 " + tag);
            r1.createCell(2).setCellValue("Nguyễn Quang");
            r1.createCell(3).setCellValue("NXB Giáo dục");
            r1.createCell(4).setCellValue(2025);
            r1.createCell(5).setCellValue("978-604-88-" + tag.substring(0, 4) + "-2");
            r1.createCell(6).setCellValue("THAM_KHAO");
            r1.createCell(7).setCellValue("LY");
            r1.createCell(8).setCellValue(12);
            r1.createCell(9).setCellValue("Kệ B2");
            r1.createCell(10).setCellValue(3);
            r1.createCell(11).setCellValue("MUA");

            Row r2 = sh.createRow(7);
            r2.createCell(0).setCellValue(2);
            r2.createCell(1).setCellValue("Sách Toán Đã Có");
            r2.createCell(2).setCellValue("Tác Giả Cũ");
            r2.createCell(5).setCellValue(existingIsbn);
            r2.createCell(6).setCellValue("SGK");
            r2.createCell(10).setCellValue(2);
            r2.createCell(11).setCellValue("TANG");

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            validBooksBytes = out.toByteArray();
        }
        MockMultipartFile validBooksFile = new MockMultipartFile("file", "valid-books.xlsx", XLSX_MIME, validBooksBytes);
        String bookPrevStr = mvc.perform(multipart("/api/v1/library/excel/books/import/preview")
                        .file(validBooksFile).with(user(pLib)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.canImport").value(true))
                .andExpect(jsonPath("$.data.newTitlesCount").value(1))
                .andExpect(jsonPath("$.data.matchedExistingTitlesCount").value(1))
                .andExpect(jsonPath("$.data.totalCopiesToCreate").value(5))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        String bookToken = JSON.readTree(bookPrevStr).get("data").get("previewToken").asText();

        // Sai token -> 400 PREVIEW_MISMATCH
        mvc.perform(multipart("/api/v1/library/excel/books/import/confirm")
                        .file(validBooksFile).param("previewToken", "mismatch")
                        .with(user(pLib)).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PREVIEW_MISMATCH"));

        // Confirm thành công lần 1
        mvc.perform(multipart("/api/v1/library/excel/books/import/confirm")
                        .file(validBooksFile).param("previewToken", bookToken)
                        .with(user(pLib)).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.createdTitles").value(1))
                .andExpect(jsonPath("$.data.updatedTitles").value(1))
                .andExpect(jsonPath("$.data.createdCopies").value(5));

        Integer existingCopiesNow = jdbc.queryForObject(
                "SELECT count(*) FROM book_copies WHERE title_id = ?", Integer.class, existingTitleId);
        assertThat(existingCopiesNow).isEqualTo(3); // 1 cũ + 2 mới

        // Bấm xác nhận lần 2 với cùng file & previewToken -> 409 ALREADY_IMPORTED, không cộng thêm bản sách lần nữa!
        mvc.perform(multipart("/api/v1/library/excel/books/import/confirm")
                        .file(validBooksFile).param("previewToken", bookToken)
                        .with(user(pLib)).with(csrf()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_IMPORTED"));

        Integer existingCopiesAfterDup = jdbc.queryForObject(
                "SELECT count(*) FROM book_copies WHERE title_id = ?", Integer.class, existingTitleId);
        assertThat(existingCopiesAfterDup).isEqualTo(3);

        // 5. Tạo 1 lượt mượn quá hạn & xuất Excel Quá hạn + Thống kê 3 sheet -> mở kiểm tra nội dung bằng XSSFWorkbook
        Long cardId = jdbc.queryForObject("""
                INSERT INTO library_cards(card_no, user_id, card_type, status, issued_at, expires_at, issued_by)
                VALUES (?, ?, 'STUDENT', 'ACTIVE', now() - interval '30 days', now() + interval '300 days', ?) RETURNING id
                """, Long.class, "M7-CARD-" + tag.toUpperCase(), stuId, libId);
        Long copyId = jdbc.queryForObject("SELECT id FROM book_copies WHERE title_id = ? ORDER BY id ASC LIMIT 1", Long.class, existingTitleId);
        Instant borrowedAt = Instant.now().minus(25, ChronoUnit.DAYS);
        Instant dueAt = Instant.now().minus(10, ChronoUnit.DAYS);
        jdbc.update("""
                INSERT INTO loans(card_id, copy_id, borrowed_at, due_at, late_days, status, handled_by)
                VALUES (?, ?, ?, ?, 10, 'OVERDUE', ?)
                """, cardId, copyId, Timestamp.from(borrowedAt), Timestamp.from(dueAt), libId);

        byte[] overdueXlsx = mvc.perform(get("/api/v1/library/excel/overdue/export").with(user(pHt)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.containsString("danh-sach-muon-qua-han-")))
                .andReturn().getResponse().getContentAsByteArray();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(overdueXlsx))) {
            Sheet sh = wb.getSheet("Sach qua han");
            assertThat(sh).isNotNull();
            boolean foundCard = false;
            for (int r = 5; r <= sh.getLastRowNum(); r++) {
                if (sh.getRow(r) != null && ("M7-CARD-" + tag.toUpperCase()).equals(sh.getRow(r).getCell(3).getStringCellValue())) {
                    foundCard = true;
                    assertThat(sh.getRow(r).getCell(10).getNumericCellValue()).isGreaterThanOrEqualTo(10.0);
                }
            }
            assertThat(foundCard).isTrue();
        }

        byte[] statsXlsx = mvc.perform(get("/api/v1/library/excel/statistics/export").with(user(pLib)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.containsString("thong-ke-thu-vien-")))
                .andReturn().getResponse().getContentAsByteArray();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(statsXlsx))) {
            assertThat(wb.getSheet("Tong quan")).isNotNull();
            assertThat(wb.getSheet("Muon theo thang va lop")).isNotNull();
            assertThat(wb.getSheet("Sach muon nhieu nhat")).isNotNull();
        }
    }

    @Test
    void dt03AcceptanceWorkbookFormulasEvaluateCleanlyAndReactToThresholdEdits() throws Exception {
        java.nio.file.Path dt03 = java.nio.file.Path.of("D:\\Đồ án chuyên ngành\\pvh-web\\docs\\acceptance\\2026-11-28\\DT-03-TINH-TAY-5-HS.xlsx");
        if (!java.nio.file.Files.exists(dt03)) {
            return;
        }
        byte[] raw = java.nio.file.Files.readAllBytes(dt03);
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(raw))) {
            assertThat(wb.getNumberOfSheets()).isEqualTo(7);
            Sheet rules = wb.getSheet("Quy tắc");
            Sheet summary = wb.getSheet("Tổng hợp");
            assertThat(rules).isNotNull();
            assertThat(summary).isNotNull();

            var evaluator = wb.getCreationHelper().createFormulaEvaluator();
            evaluator.evaluateAll();

            // Tổng cộng 5 HS mẫu trên sheet Tổng hợp (dòng 10, index 9): cột H (7) = 220 KHỚP, cột I (8) = 0 LỆCH
            assertThat(evaluator.evaluate(summary.getRow(9).getCell(7)).getNumberValue()).isEqualTo(220.0);
            assertThat(evaluator.evaluate(summary.getRow(9).getCell(8)).getNumberValue()).isEqualTo(0.0);

            // Chỗ ký "Thầy/cô kiểm tra" tồn tại và các dòng bên dưới để trống hoàn toàn
            boolean foundSignLabel = false;
            for (int r = 11; r <= summary.getLastRowNum(); r++) {
                Row row = summary.getRow(r);
                if (row != null && row.getCell(6) != null
                        && "Thầy/cô kiểm tra".equals(row.getCell(6).getStringCellValue())) {
                    foundSignLabel = true;
                    assertThat(summary.getRow(r + 2)).isNull();
                }
            }
            assertThat(foundSignLabel).isTrue();

            // Thử sửa ngưỡng Học sinh Xuất sắc ở sheet 'Quy tắc'!C14 từ 9.0 lên 10.0 -> công thức động lập tức nhảy sang LỆCH
            rules.getRow(13).getCell(2).setCellValue(10.0);
            evaluator.clearAllCachedResultValues();
            evaluator.evaluateAll();
            assertThat(evaluator.evaluate(summary.getRow(9).getCell(8)).getNumberValue()).isGreaterThan(0.0);
        }
    }
}
