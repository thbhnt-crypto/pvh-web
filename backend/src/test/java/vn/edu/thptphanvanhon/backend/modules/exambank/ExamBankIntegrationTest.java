package vn.edu.thptphanvanhon.backend.modules.exambank;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.AbstractIntegrationTest;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.portal.news-sync.enabled=false")
@AutoConfigureMockMvc
@Transactional
class ExamBankIntegrationTest extends AbstractIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;
    @Autowired VnhsgeCatalogImporter vnhsgeImporter;
    @Autowired QuestionFileImporter fileImporter;

    @Test
    void fullWorkflowVnhsgeImportFileImportsMatrixShareApproveTimedAttemptAutoSubmitManualGradeStatsAndStudyTopics() throws Exception {
        // 1. Verify VNHSGE idempotent import matches source JSON counts 100% (NHD-01) with 0 uploaded image files
        Path vnhsgeRoot = Path.of("C:/pvh-native/datasets/vnhsge");
        if (Files.isDirectory(vnhsgeRoot.resolve("Dataset/VNHSGE-V/JSON format"))) {
            Integer storedFilesBefore = jdbc.queryForObject("SELECT count(*) FROM stored_files", Integer.class);
            var summary = vnhsgeImporter.importFromRoot(vnhsgeRoot);
            assertThat(summary.totalQuestions()).isEqualTo(17054);
            assertThat(summary.dbCounts()).isEqualTo(summary.sourceCounts());
            assertThat(summary.dbCounts()).containsAllEntriesOf(Map.of(
                    "TOAN", 2550,
                    "ANH", 2500,
                    "LY", 2000,
                    "SU", 2000,
                    "DIA", 2000,
                    "GDCD", 1997,
                    "SINH", 1990,
                    "HOA", 1987,
                    "VAN", 30
            ));
            Integer storedFilesAfter = jdbc.queryForObject("SELECT count(*) FROM stored_files", Integer.class);
            assertThat(storedFilesAfter).isEqualTo(storedFilesBefore);
        }

        // Setup synthetic users, departments, academic year, classes, students & combinations
        long yearId = jdbc.queryForObject("""
                INSERT INTO academic_years(name, start_date, end_date, is_current)
                VALUES ('M5-2026-2027', DATE '2026-09-05', DATE '2027-05-31', FALSE) RETURNING id
                """, Long.class);
        long term1Id = jdbc.queryForObject("""
                INSERT INTO terms(academic_year_id, name, term_number, start_date, end_date, is_current)
                VALUES (?, 'HK1', 1, DATE '2026-09-05', DATE '2027-01-15', FALSE) RETURNING id
                """, Long.class, yearId);

        long teacherMathId = insertUser("m5_gv_toan", "GV Toán");
        long headMathId = insertUser("m5_tt_toan", "TT Toán");
        long headVanId = insertUser("m5_tt_van", "TT Văn");
        long giaoVuId = insertUser("m5_giaovu", "Giáo vụ M5");
        long adminId = insertUser("m5_admin", "Admin Kỹ thuật");
        long st12A1 = insertStudent("m5_hs_12a1", "M5-HS-001", "Học sinh 12A1");
        long st12A2 = insertStudent("m5_hs_12a2", "M5-HS-002", "Học sinh 12A2");

        jdbc.update("INSERT INTO department_members(department_id, user_id, role_in_dept) VALUES ('TO_TOAN', ?, 'MEMBER')", teacherMathId);
        jdbc.update("INSERT INTO department_members(department_id, user_id, role_in_dept) VALUES ('TO_TOAN', ?, 'HEAD')", headMathId);
        jdbc.update("INSERT INTO department_members(department_id, user_id, role_in_dept) VALUES ('TO_VAN', ?, 'HEAD')", headVanId);

        UserPrincipal pTeacherMath = actor(teacherMathId, "teacher", "DEPARTMENT", "TO_TOAN");
        UserPrincipal pHeadMath = actor(headMathId, "to_truong", "DEPARTMENT", "TO_TOAN");
        UserPrincipal pHeadVan = actor(headVanId, "to_truong", "DEPARTMENT", "TO_VAN");
        UserPrincipal pGiaoVu = actor(giaoVuId, "giao_vu", "GLOBAL", "*");
        UserPrincipal pAdmin = actor(adminId, "admin", "GLOBAL", "*");
        UserPrincipal pStudent12A1 = actor(st12A1, "student", "SELF", "self");
        UserPrincipal pStudent12A2 = actor(st12A2, "student", "SELF", "self");

        if (Files.isDirectory(vnhsgeRoot.resolve("Dataset/VNHSGE-V/JSON format"))) {
            // Verify on-demand streaming of a VNHSGE question figure without duplicating image files into stored_files
            Long qWithImg = jdbc.queryForObject("""
                    SELECT id FROM qb_questions
                    WHERE source = 'VNHSGE' AND jsonb_array_length(question_image_refs) > 0
                    ORDER BY id ASC LIMIT 1
                    """, Long.class);
            assertThat(qWithImg).isNotNull();
            MvcResult imgRes = mvc.perform(with(get("/api/v1/exambank/questions/" + qWithImg + "/media/question"), pGiaoVu))
                    .andExpect(status().isOk())
                    .andReturn();
            assertThat(imgRes.getResponse().getContentAsByteArray().length).isGreaterThan(100);
        }

        // Verify M4 QC Study-Topic combination configuration (custom 3 subjects instead of alphabetical!)
        String comboRes = mvc.perform(with(post("/api/v1/academic/subject-combinations").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "academicYearId", yearId,
                                "code", "M5-KHXH",
                                "name", "Tổ hợp KHXH M5",
                                "electiveSubjectIds", List.of("LY", "DIA", "GDCD", "SINH"),
                                "studyTopicSubjectIds", List.of("VAN", "SU", "DIA")
                        ))), pGiaoVu))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.studyTopicSubjects[0]").value("VAN"))
                .andExpect(jsonPath("$.data.studyTopicSubjects[1]").value("SU"))
                .andExpect(jsonPath("$.data.studyTopicSubjects[2]").value("DIA"))
                .andReturn().getResponse().getContentAsString();
        long comboId = json.readTree(comboRes).get("data").get("id").asLong();

        long class12A1 = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, combination_id, student_count)
                VALUES (?, '12A1-M5', 12, ?, ?, 1) RETURNING id
                """, Long.class, yearId, teacherMathId, comboId);
        long class12A2 = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, combination_id, student_count)
                VALUES (?, '12A2-M5', 12, ?, ?, 1) RETURNING id
                """, Long.class, yearId, teacherMathId, comboId);

        jdbc.update("INSERT INTO enrollments(student_id, class_id, academic_year_id, status) VALUES (?, ?, ?, 'STUDYING')",
                st12A1, class12A1, yearId);
        jdbc.update("INSERT INTO enrollments(student_id, class_id, academic_year_id, status) VALUES (?, ?, ?, 'STUDYING')",
                st12A2, class12A2, yearId);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id, term_id, class_id, subject_id, teacher_id) VALUES (?, ?, ?, 'TOAN', ?)",
                yearId, term1Id, class12A1, teacherMathId);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id, term_id, class_id, subject_id, teacher_id) VALUES (?, ?, ?, 'VAN', ?)",
                yearId, term1Id, class12A1, headVanId);
        jdbc.update("INSERT INTO teaching_assignments(academic_year_id, term_id, class_id, subject_id, teacher_id) VALUES (?, ?, ?, 'LY', ?)",
                yearId, term1Id, class12A1, teacherMathId);

        // VAN is configured in studyTopicSubjects -> has CĐ column; LY is NOT in studyTopicSubjects -> NO CĐ column!
        mvc.perform(with(get("/api/v1/grading/gradebooks/" + class12A1 + "/VAN?termId=" + term1Id), pGiaoVu))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.columns[?(@.key=='CD')]").isNotEmpty());
        mvc.perform(with(get("/api/v1/grading/gradebooks/" + class12A1 + "/LY?termId=" + term1Id), pGiaoVu))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.columns[?(@.key=='CD')]").isEmpty());

        // 2. Import questions from all 4 formats: XLSX, CSV, GIFT, MOODLE_XML (approved via pHeadMath)
        byte[] xlsxBytes = fileImporter.buildTemplate("XLSX").bytes();
        MockMultipartFile xlsxFile = new MockMultipartFile("file", "questions.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsxBytes);
        mvc.perform(with(multipart("/api/v1/exambank/questions/import").file(xlsxFile).with(csrf())
                        .param("format", "XLSX").param("subjectId", "TOAN").param("grade", "12"), pHeadMath))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.importedCount").value(4));

        Path samplesDir = Path.of("../infra/scripts/import-vnhsge/samples");
        if (Files.isDirectory(samplesDir)) {
            MockMultipartFile giftFile = new MockMultipartFile("file", "sample-questions.gift",
                    "text/plain", Files.readAllBytes(samplesDir.resolve("sample-questions.gift")));
            mvc.perform(with(multipart("/api/v1/exambank/questions/import").file(giftFile).with(csrf())
                            .param("format", "GIFT").param("subjectId", "TOAN").param("grade", "12"), pHeadMath))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.importedCount").value(4));

            MockMultipartFile xmlFile = new MockMultipartFile("file", "sample-questions.moodle.xml",
                    "application/xml", Files.readAllBytes(samplesDir.resolve("sample-questions.moodle.xml")));
            mvc.perform(with(multipart("/api/v1/exambank/questions/import").file(xmlFile).with(csrf())
                            .param("format", "MOODLE_XML").param("subjectId", "TOAN").param("grade", "12"), pHeadMath))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.importedCount").value(3));
        }

        // 3. Optimistic lock check on question update (409 on stale version)
        String qCreatedStr = mvc.perform(with(post("/api/v1/exambank/questions").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "subjectId":"TOAN","grade":12,"topic":"Đạo hàm","type":"MCQ","difficulty":"NB",
                                  "content":"Đạo hàm của y = x^2 là:","answerKey":"A",
                                  "options":[{"label":"A","content":"2x","isCorrect":true},{"label":"B","content":"x","isCorrect":false}]
                                }
                                """), pTeacherMath))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long qTeacherId = json.readTree(qCreatedStr).get("data").get("id").asLong();

        mvc.perform(with(put("/api/v1/exambank/questions/" + qTeacherId).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "version":99,"subjectId":"TOAN","grade":12,"topic":"Đạo hàm","type":"MCQ","difficulty":"NB",
                                  "content":"Đạo hàm sửa","answerKey":"A",
                                  "options":[{"label":"A","content":"2x","isCorrect":true},{"label":"B","content":"x","isCorrect":false}]
                                }
                                """), pTeacherMath))
                .andExpect(status().isConflict());

        // 4. Generate exam from matrix (1 MCQ NB + 1 TRUE_FALSE_4 TH + 1 SHORT_ANSWER VD + 1 ESSAY VDC = 5.0 pts)
        String genExamStr = mvc.perform(with(post("/api/v1/exambank/exams/generate").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title":"Đề kiểm tra tổng hợp Toán 12 M5",
                                  "subjectId":"TOAN","grade":12,"examType":"MOCK","durationMin":45,"seed":42,
                                  "matrix":[
                                    {"type":"MCQ","difficulty":"NB","count":1,"pointsEach":1.0},
                                    {"type":"TRUE_FALSE_4","difficulty":"TH","count":1,"pointsEach":1.0},
                                    {"type":"SHORT_ANSWER","difficulty":"VD","count":1,"pointsEach":1.0},
                                    {"type":"ESSAY","difficulty":"VDC","count":1,"pointsEach":2.0}
                                  ]
                                }
                                """), pTeacherMath))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.exam.questionCount").value(4))
                .andExpect(jsonPath("$.data.exam.totalPoints").value(5.0))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode examRoot = json.readTree(genExamStr).get("data");
        long examId = examRoot.get("exam").get("id").asLong();

        // Extract generated question IDs by type
        long mcqId = 0, tfId = 0, saId = 0, essayId = 0;
        for (JsonNode qi : examRoot.get("questions")) {
            JsonNode qNode = qi.get("question");
            String t = qNode.get("type").asText();
            long id = qNode.get("id").asLong();
            switch (t) {
                case "MCQ" -> mcqId = id;
                case "TRUE_FALSE_4" -> tfId = id;
                case "SHORT_ANSWER" -> saId = id;
                case "ESSAY" -> essayId = id;
            }
        }

        // 5. Share to department -> wrong dept head (TO_VAN) gets 403 -> TO_TOAN head approves 200 -> Dept report sharedExamsCount >= 1
        mvc.perform(with(post("/api/v1/exambank/exams/" + examId + "/share").with(csrf()), pTeacherMath))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SHARED"));

        mvc.perform(with(post("/api/v1/exambank/exams/" + examId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"APPROVE\"}"), pHeadVan))
                .andExpect(status().isForbidden());

        mvc.perform(with(post("/api/v1/exambank/exams/" + examId + "/review").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"APPROVE\",\"reviewNotes\":\"Đề chuẩn ma trận tổ Toán\"}"), pHeadMath))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        mvc.perform(with(get("/api/v1/departments/TO_TOAN/report?academicYearId=" + yearId), pHeadMath))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sharedExamsCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        // 6. Assign exam ONLY to class12A1 (maxAttempts=2)
        Instant now = Instant.now();
        String asgStr = mvc.perform(with(post("/api/v1/exambank/exams/" + examId + "/assignments").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "classIds", List.of(class12A1),
                                "openAt", now.minusSeconds(300).toString(),
                                "closeAt", now.plusSeconds(3600).toString(),
                                "maxAttempts", 2
                        ))), pTeacherMath))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long assignmentId = json.readTree(asgStr).get("data").get(0).get("id").asLong();

        // Student of class 12A2 MUST be forbidden (403)
        mvc.perform(with(post("/api/v1/exambank/assignments/" + assignmentId + "/attempts").with(csrf()), pStudent12A2))
                .andExpect(status().isForbidden());

        // Snapshot official gradebook scores count BEFORE practice exam attempts (NHD-06)
        int officialScoresBefore = jdbc.queryForObject("SELECT count(*) FROM scores", Integer.class);
        int officialAssessmentsBefore = jdbc.queryForObject("SELECT count(*) FROM assessments", Integer.class);

        // 7. Attempt #1: Start -> Verify NH-08 (answerKey & isCorrect hidden while IN_PROGRESS) -> Submit -> Grade Essay
        MvcResult start1 = mvc.perform(with(post("/api/v1/exambank/assignments/" + assignmentId + "/attempts").with(csrf()), pStudent12A1))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.data.questions[0].answerKey").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.data.questions[0].explanation").value(org.hamcrest.Matchers.nullValue()))
                .andReturn();
        long att1Id = json.readTree(start1.getResponse().getContentAsString(StandardCharsets.UTF_8)).get("data").get("attemptId").asLong();

        // Answer MCQ="A" (1.0), TRUE_FALSE_4 with 3/4 correct "a:T,b:F,c:T,d:T" (0.50), SHORT_ANSWER="9,0" (1.0), ESSAY text
        // Expected autoScore = 1.00 + 0.50 + 1.00 = 2.50, status = SUBMITTED (waiting for essay)
        String submitPayload = json.writeValueAsString(Map.of("answers", List.of(
                Map.of("questionId", mcqId, "answer", "A"),
                Map.of("questionId", tfId, "answer", "a:T,b:F,c:T,d:T"),
                Map.of("questionId", saId, "answer", "9,0"),
                Map.of("questionId", essayId, "answer", "Giao điểm x=-1, x=3; S = 32/3.")
        )));
        mvc.perform(with(post("/api/v1/exambank/attempts/" + att1Id + "/submit").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(submitPayload), pStudent12A1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.data.autoScore").value(2.5))
                .andExpect(jsonPath("$.data.pendingManualCount").value(1));

        // Cannot modify after submit -> 409
        mvc.perform(with(put("/api/v1/exambank/attempts/" + att1Id + "/answers").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(submitPayload), pStudent12A1))
                .andExpect(status().isConflict());

        // Teacher grades Essay (1.75 / 2.00) -> status = GRADED, finalScore = 2.50 + 1.75 = 4.25
        mvc.perform(with(post("/api/v1/exambank/attempts/" + att1Id + "/grade").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("grades", List.of(
                                Map.of("questionId", essayId, "score", 1.75, "teacherComment", "Trình bày tốt")
                        )))), pTeacherMath))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("GRADED"))
                .andExpect(jsonPath("$.data.manualScore").value(1.75))
                .andExpect(jsonPath("$.data.finalScore").value(4.25));

        // 8. Attempt #2: Test server-enforced timeout auto-submit (NH-07)
        String start2Str = mvc.perform(with(post("/api/v1/exambank/assignments/" + assignmentId + "/attempts").with(csrf()), pStudent12A1))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long att2Id = json.readTree(start2Str).get("data").get("attemptId").asLong();

        // Save 1 draft answer before timeout
        mvc.perform(with(put("/api/v1/exambank/attempts/" + att2Id + "/answers").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("answers", List.of(
                                Map.of("questionId", mcqId, "answer", "A")
                        )))), pStudent12A1))
                .andExpect(status().isOk());

        // Simulate server clock passing expires_at
        jdbc.update("UPDATE qb_attempts SET expires_at = ? WHERE id = ?",
                Timestamp.from(Instant.now().minusSeconds(10)), att2Id);

        // Late answer attempt MUST be ignored and previously saved answer ("A" = 1.0) auto-submitted!
        mvc.perform(with(put("/api/v1/exambank/attempts/" + att2Id + "/answers").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("answers", List.of(
                                Map.of("questionId", mcqId, "answer", "B"),
                                Map.of("questionId", saId, "answer", "9")
                        )))), pStudent12A1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.autoSubmittedByTimeout").value(true))
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.data.autoScore").value(1.0));

        // 3rd attempt exceeds maxAttempts=2 -> 409
        mvc.perform(with(post("/api/v1/exambank/assignments/" + assignmentId + "/attempts").with(csrf()), pStudent12A1))
                .andExpect(status().isConflict());

        // 9. Statistics & Progress + PQ-04 Technical Admin forbidden (403) + NHD-06 official scores untouched
        mvc.perform(with(get("/api/v1/exambank/exams/" + examId + "/statistics?classId=" + class12A1), pTeacherMath))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalSubmittedOrGraded").value(2))
                .andExpect(jsonPath("$.data.questionStats.length()").value(4));

        mvc.perform(with(get("/api/v1/exambank/student/progress"), pStudent12A1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.completedExamsCount").value(1));

        mvc.perform(with(get("/api/v1/exambank/stats/students/" + st12A1), pAdmin))
                .andExpect(status().isForbidden());

        int officialScoresAfter = jdbc.queryForObject("SELECT count(*) FROM scores", Integer.class);
        int officialAssessmentsAfter = jdbc.queryForObject("SELECT count(*) FROM assessments", Integer.class);
        assertThat(officialScoresAfter).isEqualTo(officialScoresBefore);
        assertThat(officialAssessmentsAfter).isEqualTo(officialAssessmentsBefore);

        // 10. Vòng 2 ca biên Ngân hàng đề:
        // (a) Đề không có câu hỏi (chỉ đính kèm file_id) -> chặn giao bài trực tuyến cho lớp (400 EMPTY_EXAM_QUESTIONS)
        java.util.UUID dummyFileId = jdbc.queryForObject("""
                INSERT INTO stored_files(id, created_at, file_name, original_name, content_type, file_size, bucket_name, object_key, uploaded_by, is_public)
                VALUES (gen_random_uuid(), CURRENT_TIMESTAMP, 'de-on.pdf', 'de-on.pdf', 'application/pdf', 128, 'local', 'dummy/de-on.pdf', ?, FALSE)
                RETURNING id
                """, java.util.UUID.class, String.valueOf(teacherMathId));
        String emptyQExamStr = mvc.perform(with(post("/api/v1/exambank/exams").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "title", "Đề PDF không câu hỏi",
                                "subjectId", "TOAN",
                                "grade", 12,
                                "examType", "PRACTICE",
                                "durationMin", 30,
                                "fileId", dummyFileId.toString(),
                                "questions", List.of()
                        ))), pTeacherMath))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long emptyQExamId = json.readTree(emptyQExamStr).get("data").get("exam").get("id").asLong();

        mvc.perform(with(post("/api/v1/exambank/exams/" + emptyQExamId + "/assignments").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "classIds", List.of(class12A1),
                                "openAt", now.minusSeconds(60).toString(),
                                "closeAt", now.plusSeconds(3600).toString(),
                                "maxAttempts", 1
                        ))), pTeacherMath))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("EMPTY_EXAM_QUESTIONS"));

        // (b) Giao đề với cửa sổ đã đóng (closeAt <= now) -> 400 ASSIGNMENT_WINDOW_CLOSED; giao đề cho lớp thuộc năm học đã kết thúc -> 409 CLASS_CLOSED
        mvc.perform(with(post("/api/v1/exambank/exams/" + examId + "/assignments").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "classIds", List.of(class12A1),
                                "openAt", now.minusSeconds(3600).toString(),
                                "closeAt", now.minusSeconds(10).toString(),
                                "maxAttempts", 1
                        ))), pTeacherMath))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("ASSIGNMENT_WINDOW_CLOSED"));

        long closedYearId = jdbc.queryForObject("""
                INSERT INTO academic_years(name, start_date, end_date, is_current)
                VALUES ('M5-CLOSED-2024', DATE '2024-09-05', DATE '2025-05-31', FALSE) RETURNING id
                """, Long.class);
        long closedClassId = jdbc.queryForObject("""
                INSERT INTO classes(academic_year_id, name, grade_level, homeroom_teacher_id, student_count)
                VALUES (?, '12A9-CLOSED', 12, ?, 1) RETURNING id
                """, Long.class, closedYearId, teacherMathId);
        mvc.perform(with(post("/api/v1/exambank/exams/" + examId + "/assignments").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "classIds", List.of(closedClassId),
                                "openAt", now.minusSeconds(60).toString(),
                                "closeAt", now.plusSeconds(3600).toString(),
                                "maxAttempts", 1
                        ))), pTeacherMath))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CLASS_CLOSED"));

        // (c) Nộp đúng giây hết giờ (expires_at vừa qua 1 giây) vẫn ghi nhận đáp án cuối cùng; và 2 tab mở cùng 1 lượt trả cùng attemptId
        jdbc.update("UPDATE qb_exam_assignments SET max_attempts = 4 WHERE id = ?", assignmentId);
        String tab1Str = mvc.perform(with(post("/api/v1/exambank/assignments/" + assignmentId + "/attempts").with(csrf()), pStudent12A1))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        String tab2Str = mvc.perform(with(post("/api/v1/exambank/assignments/" + assignmentId + "/attempts").with(csrf()), pStudent12A1))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long tab1AttemptId = json.readTree(tab1Str).get("data").get("attemptId").asLong();
        long tab2AttemptId = json.readTree(tab2Str).get("data").get("attemptId").asLong();
        assertThat(tab2AttemptId).isEqualTo(tab1AttemptId);

        // Đặt expires_at vừa qua đúng 1 giây (nằm trong ngưỡng dung sai 2s khi bấm Nộp đúng 00:00)
        jdbc.update("UPDATE qb_attempts SET expires_at = ? WHERE id = ?",
                Timestamp.from(Instant.now().minusSeconds(1)), tab1AttemptId);
        mvc.perform(with(post("/api/v1/exambank/attempts/" + tab1AttemptId + "/submit").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("answers", List.of(
                                Map.of("questionId", mcqId, "answer", "A"),
                                Map.of("questionId", saId, "answer", "9,0")
                        )))), pStudent12A1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.autoScore").value(2.0));

        // Tab thứ 2 bấm nộp lại cùng lượt -> 409 ATTEMPT_ALREADY_SUBMITTED
        mvc.perform(with(post("/api/v1/exambank/attempts/" + tab1AttemptId + "/submit").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("answers", List.of()))), pStudent12A1))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ATTEMPT_ALREADY_SUBMITTED"));
    }

    private long insertUser(String username, String fullName) {
        return jdbc.queryForObject("""
                INSERT INTO users(username, email, password_hash, full_name)
                VALUES (?, ?, 'disabled', ?) RETURNING id
                """, Long.class, username, username + "@demo.example.test", fullName);
    }

    private long insertStudent(String username, String code, String fullName) {
        long uid = insertUser(username, fullName);
        jdbc.update("""
                INSERT INTO students(id, student_code, date_of_birth, gender, enrollment_year, status)
                VALUES (?, ?, DATE '2009-05-15', 'MALE', 2024, 'STUDYING')
                """, uid, code);
        return uid;
    }

    private static <B extends org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder<B>> B with(B b, UserPrincipal p) {
        return b.with(authentication(new UsernamePasswordAuthenticationToken(p, null, p.getAuthorities())));
    }

    private static UserPrincipal actor(long id, String role, String scopeType, String scopeId) {
        return UserPrincipal.builder()
                .id(id)
                .username("u_" + id)
                .email("u_" + id + "@demo.example.test")
                .fullName("User " + id)
                .status("ACTIVE")
                .mustChangePassword(false)
                .securityVersion(1L)
                .grants(List.of(GrantDto.builder().roleId(role).scopeType(scopeType).scopeId(scopeId).build()))
                .permissions(List.of())
                .authorities(List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_" + role.toUpperCase())))
                .build();
    }
}
