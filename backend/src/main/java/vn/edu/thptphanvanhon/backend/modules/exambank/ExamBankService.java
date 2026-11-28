package vn.edu.thptphanvanhon.backend.modules.exambank;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.storage.FileStorageService;
import vn.edu.thptphanvanhon.backend.modules.exambank.ExamBankDtos.*;

import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.PreparedStatement;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ExamBankService {

    private static final Set<String> QUESTION_TYPES = Set.of("MCQ", "TRUE_FALSE_4", "SHORT_ANSWER", "ESSAY");
    private static final Set<String> DIFFICULTIES = Set.of("NB", "TH", "VD", "VDC");
    private static final Set<String> EXAM_TYPES = Set.of("QUIZ15", "MIDTERM", "FINAL", "MOCK", "PRACTICE");
    private static final Set<String> STAFF_ACADEMIC_ROLES = Set.of(
            "teacher", "gv_bomon", "gv_chunhiem", "to_truong", "to_pho",
            "giao_vu", "hieu_truong", "pho_hieu_truong", "principal"
    );
    private static final Set<String> LEADERSHIP_ROLES = Set.of(
            "hieu_truong", "pho_hieu_truong", "principal"
    );

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final VnhsgeCatalogImporter vnhsgeImporter;
    private final QuestionFileImporter fileImporter;
    private final FileStorageService fileStorage;
    private final AuditService audit;

    // =========================================================================
    // 1. QUESTION BANK (CRUD, Import, Share, Department Head Review, Media)
    // =========================================================================

    @Transactional(readOnly = true)
    public Page<QuestionDto> listQuestions(
            UserPrincipal viewer, String subjectId, Integer grade, String topic, String type,
            String difficulty, String source, String status, String departmentId,
            Boolean ownerOnly, String q, int page, int size) {
        requireStaffAcademic(viewer);
        int p = Math.max(0, page);
        int sz = Math.clamp(size, 1, 100);

        StringBuilder where = new StringBuilder(" WHERE q.deleted_at IS NULL ");
        List<Object> args = new ArrayList<>();

        if (!isLeadershipOrGiaoVu(viewer)) {
            String myDept = findUserDeptId(viewer.getId());
            if (myDept != null) {
                where.append(" AND (q.source = 'VNHSGE' OR q.owner_id = ? OR q.status = 'APPROVED' OR (q.department_id = ? AND q.status IN ('SHARED','APPROVED'))) ");
                args.add(viewer.getId());
                args.add(myDept);
            } else {
                where.append(" AND (q.source = 'VNHSGE' OR q.owner_id = ? OR q.status = 'APPROVED') ");
                args.add(viewer.getId());
            }
        }

        if (Boolean.TRUE.equals(ownerOnly)) {
            where.append(" AND q.owner_id = ? ");
            args.add(viewer.getId());
        }
        if (subjectId != null && !subjectId.isBlank()) {
            where.append(" AND q.subject_id = ? ");
            args.add(subjectId.strip().toUpperCase(Locale.ROOT));
        }
        if (grade != null) {
            where.append(" AND q.grade = ? ");
            args.add(grade.shortValue());
        }
        if (topic != null && !topic.isBlank()) {
            where.append(" AND lower(COALESCE(q.topic,'')) LIKE ? ");
            args.add("%" + topic.strip().toLowerCase(Locale.ROOT) + "%");
        }
        if (type != null && !type.isBlank()) {
            where.append(" AND q.type = ? ");
            args.add(type.strip().toUpperCase(Locale.ROOT));
        }
        if (difficulty != null && !difficulty.isBlank()) {
            String d = difficulty.strip().toUpperCase(Locale.ROOT);
            if ("UNSPECIFIED".equals(d) || "NONE".equals(d)) {
                where.append(" AND q.difficulty IS NULL ");
            } else {
                where.append(" AND q.difficulty = ? ");
                args.add(d);
            }
        }
        if (source != null && !source.isBlank()) {
            where.append(" AND q.source = ? ");
            args.add(source.strip().toUpperCase(Locale.ROOT));
        }
        if (status != null && !status.isBlank()) {
            where.append(" AND q.status = ? ");
            args.add(status.strip().toUpperCase(Locale.ROOT));
        }
        if (departmentId != null && !departmentId.isBlank()) {
            where.append(" AND q.department_id = ? ");
            args.add(departmentId.strip());
        }
        if (q != null && !q.isBlank()) {
            where.append(" AND (lower(q.content) LIKE ? OR lower(COALESCE(q.topic,'')) LIKE ? OR lower(COALESCE(q.source_ref,'')) LIKE ?) ");
            String kw = "%" + q.strip().toLowerCase(Locale.ROOT) + "%";
            args.add(kw);
            args.add(kw);
            args.add(kw);
        }

        Long total = jdbc.queryForObject("SELECT count(*) FROM qb_questions q " + where, Long.class, args.toArray());
        long totalElements = total == null ? 0L : total;

        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(sz);
        pageArgs.add((long) p * sz);

        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT q.*, s.name AS subject_name, u.full_name AS owner_name
                FROM qb_questions q
                JOIN subjects s ON s.id = q.subject_id
                LEFT JOIN users u ON u.id = q.owner_id
                """ + where + " ORDER BY q.id DESC LIMIT ? OFFSET ?", pageArgs.toArray());

        List<QuestionDto> content = mapQuestionsBatch(rows, true);
        return new PageImpl<>(content, PageRequest.of(p, sz), totalElements);
    }

    @Transactional(readOnly = true)
    public SourcesSummaryDto getSourcesSummary(UserPrincipal viewer) {
        requireStaffAcademic(viewer);
        List<SourceSubjectCountDto> bySubject = jdbc.query("""
                SELECT s.id AS subject_id, s.name AS subject_name,
                       count(q.id) FILTER (WHERE q.source = 'VNHSGE') AS vnhsge_cnt,
                       count(q.id) FILTER (WHERE q.source = 'TEACHER') AS teacher_cnt,
                       count(q.id) FILTER (WHERE q.source = 'IMPORT') AS import_cnt,
                       count(q.id) AS total_cnt
                FROM subjects s
                LEFT JOIN qb_questions q ON q.subject_id = s.id AND q.deleted_at IS NULL
                WHERE s.id <> 'CHUYEN_DE'
                GROUP BY s.id, s.name
                HAVING count(q.id) > 0 OR s.evaluation_mode = 'SCORE'
                ORDER BY total_cnt DESC, s.id ASC
                """, (rs, i) -> new SourceSubjectCountDto(
                rs.getString("subject_id"),
                rs.getString("subject_name"),
                rs.getInt("vnhsge_cnt"),
                rs.getInt("teacher_cnt"),
                rs.getInt("import_cnt"),
                rs.getInt("total_cnt")
        ));
        int total = bySubject.stream().mapToInt(SourceSubjectCountDto::totalCount).sum();
        int vnhsgeTotal = bySubject.stream().mapToInt(SourceSubjectCountDto::vnhsgeCount).sum();
        return new SourcesSummaryDto(
                total,
                vnhsgeTotal,
                VnhsgeCatalogImporter.VNHSGE_CITATION,
                "https://github.com/Xdao85/VNHSGE",
                bySubject
        );
    }

    @Transactional(readOnly = true)
    public QuestionDto getQuestion(UserPrincipal viewer, long id) {
        requireStaffAcademic(viewer);
        return loadQuestionOr404(id, true);
    }

    @Transactional
    public QuestionDto createQuestion(UserPrincipal viewer, UpsertQuestionRequest req) {
        requireStaffAcademic(viewer);
        return insertQuestionInternal(viewer, req, "TEACHER");
    }

    @Transactional
    public QuestionDto updateQuestion(UserPrincipal viewer, long id, UpsertQuestionRequest req) {
        requireStaffAcademic(viewer);
        QuestionDto existing = loadQuestionOr404(id, true);
        if ("VNHSGE".equals(existing.source()) && !isLeadership(viewer)) {
            throw forbidden("Câu hỏi gốc từ bộ dữ liệu học thuật VNHSGE không được sửa trực tiếp; hãy nhân bản thành câu hỏi mới.");
        }
        requireQuestionWrite(viewer, existing);

        ValidatedQuestion vq = validateQuestionInput(req);
        long expectedVer = req.version() == null ? existing.version() : req.version();

        int updated = jdbc.update("""
                UPDATE qb_questions
                SET subject_id = ?, grade = ?, topic = ?, type = ?, difficulty = ?, content = ?,
                    answer_key = ?, explanation = ?, media_file_ids = ?::jsonb,
                    updated_at = now(), version = version + 1
                WHERE id = ? AND version = ? AND deleted_at IS NULL
                """,
                vq.subjectId(), (short) vq.grade(), vq.topic(), vq.type(), vq.difficulty(),
                vq.content(), vq.answerKey(), vq.explanation(), vq.mediaIdsJson(),
                id, expectedVer);
        if (updated == 0) {
            throw conflict("DATA_CONFLICT", "Câu hỏi đã được thay đổi ở phiên khác. Vui lòng tải lại.");
        }

        replaceOptions(id, vq.options());
        recordAudit(viewer, "QB_QUESTION_UPDATE", "QB_QUESTION", String.valueOf(id), "{\"type\":\"" + vq.type() + "\"}");
        return loadQuestionOr404(id, true);
    }

    @Transactional
    public void deleteQuestion(UserPrincipal viewer, long id) {
        requireStaffAcademic(viewer);
        QuestionDto existing = loadQuestionOr404(id, true);
        requireQuestionWrite(viewer, existing);
        jdbc.update("UPDATE qb_questions SET deleted_at = now(), updated_at = now(), version = version + 1 WHERE id = ? AND deleted_at IS NULL", id);
        recordAudit(viewer, "QB_QUESTION_DELETE", "QB_QUESTION", String.valueOf(id), "{}");
    }

    @Transactional
    public QuestionDto shareQuestion(UserPrincipal viewer, long id) {
        requireStaffAcademic(viewer);
        QuestionDto existing = loadQuestionOr404(id, true);
        if (!Objects.equals(existing.ownerId(), viewer.getId()) && !isLeadership(viewer)) {
            throw forbidden("Chỉ tác giả câu hỏi mới được chia sẻ vào tổ chuyên môn.");
        }
        String deptId = existing.departmentId() != null ? existing.departmentId() : resolveDepartmentForSubject(existing.subjectId(), viewer.getId());
        jdbc.update("""
                UPDATE qb_questions
                SET status = 'SHARED', department_id = ?, updated_at = now(), version = version + 1
                WHERE id = ? AND deleted_at IS NULL
                """, deptId, id);
        recordAudit(viewer, "QB_QUESTION_SHARE", "QB_QUESTION", String.valueOf(id), "{\"deptId\":\"" + deptId + "\"}");
        return loadQuestionOr404(id, true);
    }

    @Transactional
    public QuestionDto reviewQuestion(UserPrincipal viewer, long id, ReviewDecisionRequest req) {
        requireStaffAcademic(viewer);
        QuestionDto existing = loadQuestionOr404(id, true);
        String deptId = existing.departmentId() != null ? existing.departmentId() : resolveDepartmentForSubject(existing.subjectId(), null);
        requireDeptReviewPermission(viewer, deptId);

        String action = req.action().strip().toUpperCase(Locale.ROOT);
        String nextStatus = switch (action) {
            case "APPROVE" -> "APPROVED";
            case "REJECT" -> "DRAFT";
            default -> throw badRequest("INVALID_REVIEW_ACTION", "Hành động duyệt phải là APPROVE hoặc REJECT.");
        };
        jdbc.update("""
                UPDATE qb_questions
                SET status = ?, reviewer_id = ?, reviewed_at = now(), review_notes = ?, updated_at = now(), version = version + 1
                WHERE id = ? AND deleted_at IS NULL
                """, nextStatus, viewer.getId(), trimOrNull(req.reviewNotes()), id);
        recordAudit(viewer, "QB_QUESTION_REVIEW", "QB_QUESTION", String.valueOf(id), "{\"status\":\"" + nextStatus + "\"}");
        return loadQuestionOr404(id, true);
    }

    @Transactional
    public ImportQuestionsResultDto importQuestions(
            UserPrincipal viewer, MultipartFile file, String format, String subjectId, Integer grade, String topic) {
        requireStaffAcademic(viewer);
        if (file == null || file.isEmpty()) {
            throw badRequest("EMPTY_FILE", "Vui lòng chọn tệp câu hỏi cần nhập.");
        }
        String subj = subjectId == null ? "" : subjectId.strip().toUpperCase(Locale.ROOT);
        requireSubjectExists(subj);
        int g = grade == null ? 12 : grade;
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (Exception e) {
            throw badRequest("FILE_READ_ERROR", "Không đọc được tệp tải lên.");
        }
        List<UpsertQuestionRequest> parsed = fileImporter.parseFile(bytes, file.getOriginalFilename(), format, subj, g, trimOrNull(topic));
        List<QuestionDto> created = new ArrayList<>(parsed.size());
        Map<String, Integer> byType = new LinkedHashMap<>();
        for (UpsertQuestionRequest r : parsed) {
            QuestionDto dto = insertQuestionInternal(viewer, r, "IMPORT");
            created.add(dto);
            byType.merge(dto.type(), 1, Integer::sum);
        }
        recordAudit(viewer, "QB_QUESTION_IMPORT", "QB_QUESTION", subj, "{\"count\":" + created.size() + "}");
        return new ImportQuestionsResultDto(created.size(), byType, created);
    }

    public ResponseEntity<byte[]> streamQuestionMedia(UserPrincipal viewer, long questionId, String slot) {
        if (viewer == null) {
            throw new AppException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Yêu cầu đăng nhập.");
        }
        boolean wantAnswerImg = "answer".equalsIgnoreCase(slot);
        if (hasRole(viewer, "student")) {
            Long studentId = findStudentIdByUserId(viewer.getId());
            if (studentId == null) {
                throw forbidden("Không tìm thấy hồ sơ học sinh.");
            }
            List<String> statuses = jdbc.queryForList("""
                    SELECT a.status
                    FROM qb_attempts a
                    JOIN qb_exam_questions eq ON eq.exam_id = a.exam_id
                    WHERE a.student_id = ? AND eq.question_id = ?
                    """, String.class, studentId, questionId);
            if (statuses.isEmpty()) {
                throw forbidden("Bạn không có quyền truy cập hình ảnh câu hỏi này.");
            }
            if (wantAnswerImg && statuses.stream().noneMatch(st -> "SUBMITTED".equals(st) || "GRADED".equals(st))) {
                throw forbidden("Không được xem hình ảnh lời giải khi đang trong thời gian làm bài.");
            }
        } else {
            requireStaffAcademic(viewer);
        }

        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT question_image_refs::text AS q_imgs, answer_image_refs::text AS a_imgs, media_file_ids::text AS m_files
                FROM qb_questions WHERE id = ? AND deleted_at IS NULL
                """, questionId);
        if (rows.isEmpty()) {
            throw notFound("QUESTION_NOT_FOUND", "Không tìm thấy câu hỏi.");
        }
        Map<String, Object> row = rows.getFirst();
        List<String> refs = parseStringList(String.valueOf(row.get(wantAnswerImg ? "a_imgs" : "q_imgs")));
        if (!refs.isEmpty()) {
            int idx = 0;
            if (slot != null && slot.matches("^\\d+$")) {
                idx = Math.min(Integer.parseInt(slot), refs.size() - 1);
            }
            Optional<Path> imgPath = vnhsgeImporter.resolveImageFile(refs.get(idx));
            if (imgPath.isPresent()) {
                try {
                    byte[] data = Files.readAllBytes(imgPath.get());
                    String ct = detectImageType(data);
                    return ResponseEntity.ok()
                            .header(HttpHeaders.CONTENT_TYPE, ct)
                            .header("X-Content-Type-Options", "nosniff")
                            .header(HttpHeaders.CACHE_CONTROL, "private, max-age=600")
                            .body(data);
                } catch (Exception ignored) {
                }
            }
        }

        List<String> mediaIds = parseStringList(String.valueOf(row.get("m_files")));
        if (!mediaIds.isEmpty()) {
            try (InputStream in = fileStorage.getFileContent(UUID.fromString(mediaIds.getFirst()))) {
                byte[] data = in.readAllBytes();
                return ResponseEntity.ok()
                        .header(HttpHeaders.CONTENT_TYPE, detectImageType(data))
                        .header("X-Content-Type-Options", "nosniff")
                        .body(data);
            } catch (Exception ignored) {
            }
        }
        throw notFound("QUESTION_MEDIA_NOT_FOUND", "Không tìm thấy tệp hình ảnh minh họa của câu hỏi.");
    }

    // =========================================================================
    // 2. EXAMS, MATRIX GENERATION, DEPARTMENT SHARING/APPROVAL & ASSIGNMENTS
    // =========================================================================

    @Transactional(readOnly = true)
    public Page<ExamSummaryDto> listExams(
            UserPrincipal viewer, String subjectId, Integer grade, Long termId, String examType,
            String status, String visibility, String departmentId, Boolean ownerOnly,
            String q, int page, int size) {
        requireStaffAcademic(viewer);
        int p = Math.max(0, page);
        int sz = Math.clamp(size, 1, 100);

        StringBuilder where = new StringBuilder(" WHERE e.deleted_at IS NULL ");
        List<Object> args = new ArrayList<>();

        if (!isLeadershipOrGiaoVu(viewer)) {
            String myDept = findUserDeptId(viewer.getId());
            if (myDept != null) {
                where.append(" AND (e.owner_id = ? OR e.status = 'APPROVED' OR (e.department_id = ? AND e.visibility IN ('DEPARTMENT','STUDENTS'))) ");
                args.add(viewer.getId());
                args.add(myDept);
            } else {
                where.append(" AND (e.owner_id = ? OR e.status = 'APPROVED') ");
                args.add(viewer.getId());
            }
        }
        if (Boolean.TRUE.equals(ownerOnly)) {
            where.append(" AND e.owner_id = ? ");
            args.add(viewer.getId());
        }
        if (subjectId != null && !subjectId.isBlank()) {
            where.append(" AND e.subject_id = ? ");
            args.add(subjectId.strip().toUpperCase(Locale.ROOT));
        }
        if (grade != null) {
            where.append(" AND e.grade = ? ");
            args.add(grade.shortValue());
        }
        if (termId != null) {
            where.append(" AND e.term_id = ? ");
            args.add(termId);
        }
        if (examType != null && !examType.isBlank()) {
            where.append(" AND e.exam_type = ? ");
            args.add(examType.strip().toUpperCase(Locale.ROOT));
        }
        if (status != null && !status.isBlank()) {
            where.append(" AND e.status = ? ");
            args.add(status.strip().toUpperCase(Locale.ROOT));
        }
        if (visibility != null && !visibility.isBlank()) {
            where.append(" AND e.visibility = ? ");
            args.add(visibility.strip().toUpperCase(Locale.ROOT));
        }
        if (departmentId != null && !departmentId.isBlank()) {
            where.append(" AND e.department_id = ? ");
            args.add(departmentId.strip());
        }
        if (q != null && !q.isBlank()) {
            where.append(" AND lower(e.title) LIKE ? ");
            args.add("%" + q.strip().toLowerCase(Locale.ROOT) + "%");
        }

        Long total = jdbc.queryForObject("SELECT count(*) FROM qb_exams e " + where, Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(sz);
        pageArgs.add((long) p * sz);

        List<ExamSummaryDto> list = jdbc.query(EXAM_SUMMARY_SELECT + where + " ORDER BY e.id DESC LIMIT ? OFFSET ?",
                this::mapExamSummary, pageArgs.toArray());
        return new PageImpl<>(list, PageRequest.of(p, sz), total == null ? 0L : total);
    }

    @Transactional(readOnly = true)
    public ExamDetailDto getExamDetail(UserPrincipal viewer, long examId) {
        requireStaffAcademic(viewer);
        ExamSummaryDto summary = loadExamSummaryOr404(examId);
        List<Map<String, Object>> qRows = jdbc.queryForList("""
                SELECT eq.ordinal AS exam_ordinal, eq.points AS exam_points, q.*, s.name AS subject_name, u.full_name AS owner_name
                FROM qb_exam_questions eq
                JOIN qb_questions q ON q.id = eq.question_id
                JOIN subjects s ON s.id = q.subject_id
                LEFT JOIN users u ON u.id = q.owner_id
                WHERE eq.exam_id = ?
                ORDER BY eq.ordinal ASC
                """, examId);
        List<QuestionDto> qDtos = mapQuestionsBatch(qRows, true);
        List<ExamQuestionItemDto> items = new ArrayList<>(qRows.size());
        for (int i = 0; i < qRows.size(); i++) {
            Map<String, Object> r = qRows.get(i);
            items.add(new ExamQuestionItemDto(
                    ((Number) r.get("exam_ordinal")).intValue(),
                    toBd(r.get("exam_points")),
                    qDtos.get(i)
            ));
        }
        List<ExamAssignmentDto> assignments = listAssignmentsInternal(examId);
        return new ExamDetailDto(summary, items, assignments);
    }

    @Transactional
    public ExamDetailDto createExam(UserPrincipal viewer, UpsertExamRequest req) {
        requireStaffAcademic(viewer);
        String subj = req.subjectId().strip().toUpperCase(Locale.ROOT);
        requireSubjectExists(subj);
        String exType = req.examType().strip().toUpperCase(Locale.ROOT);
        if (!EXAM_TYPES.contains(exType)) {
            throw badRequest("INVALID_EXAM_TYPE", "Loại đề phải thuộc QUIZ15, MIDTERM, FINAL, MOCK hoặc PRACTICE.");
        }
        List<ExamQuestionItemInput> qInputs = req.questions() == null ? List.of() : req.questions();
        if (qInputs.isEmpty() && req.fileId() == null) {
            throw badRequest("EMPTY_EXAM", "Đề ôn tập phải có danh sách câu hỏi hoặc tệp đề (PDF/DOCX) đính kèm.");
        }

        BigDecimal computedTotal = resolveExamTotalPoints(qInputs, req.totalPoints());
        String deptId = resolveDepartmentForSubject(subj, viewer.getId());
        int grade = req.grade() == null ? 12 : req.grade();
        int duration = req.durationMin() == null ? 45 : req.durationMin();

        Long examId = jdbc.queryForObject("""
                INSERT INTO qb_exams (
                    title, description, subject_id, grade, term_id, exam_type, duration_min,
                    total_points, visibility, status, file_id, owner_id, department_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OWNER', 'DRAFT', ?, ?, ?)
                RETURNING id
                """, Long.class,
                req.title().strip(), trimOrNull(req.description()), subj, (short) grade,
                req.termId(), exType, duration, computedTotal, req.fileId(), viewer.getId(), deptId);

        saveExamQuestionItems(examId, qInputs, computedTotal);
        recordAudit(viewer, "QB_EXAM_CREATE", "QB_EXAM", String.valueOf(examId), "{\"subject\":\"" + subj + "\"}");
        return getExamDetail(viewer, examId);
    }

    @Transactional
    public ExamDetailDto generateExamFromMatrix(UserPrincipal viewer, GenerateExamRequest req) {
        requireStaffAcademic(viewer);
        String subj = req.subjectId().strip().toUpperCase(Locale.ROOT);
        requireSubjectExists(subj);
        String exType = req.examType().strip().toUpperCase(Locale.ROOT);
        if (!EXAM_TYPES.contains(exType)) {
            throw badRequest("INVALID_EXAM_TYPE", "Loại đề không hợp lệ.");
        }
        int grade = req.grade() == null ? 12 : req.grade();
        int duration = req.durationMin() == null ? 45 : req.durationMin();
        long seed = req.seed() != null ? req.seed() : 20261128L;
        Random rng = new Random(seed);

        Set<Long> chosenIds = new LinkedHashSet<>();
        List<ExamQuestionItemInput> selectedItems = new ArrayList<>();

        for (MatrixRuleInput rule : req.matrix()) {
            String qType = rule.type().strip().toUpperCase(Locale.ROOT);
            if (!QUESTION_TYPES.contains(qType)) {
                throw badRequest("INVALID_QUESTION_TYPE", "Loại câu hỏi trong ma trận không hợp lệ: " + qType);
            }
            String diff = rule.difficulty() == null ? "ANY" : rule.difficulty().strip().toUpperCase(Locale.ROOT);
            StringBuilder sql = new StringBuilder("""
                    SELECT id FROM qb_questions
                    WHERE subject_id = ? AND grade = ? AND type = ?
                      AND status = 'APPROVED' AND deleted_at IS NULL
                    """);
            List<Object> params = new ArrayList<>(List.of(subj, (short) grade, qType));
            if (!diff.isEmpty() && !"ANY".equals(diff) && !"ALL".equals(diff)) {
                if ("UNSPECIFIED".equals(diff)) {
                    sql.append(" AND difficulty IS NULL ");
                } else {
                    sql.append(" AND difficulty = ? ");
                    params.add(diff);
                }
            }
            if (rule.topic() != null && !rule.topic().isBlank()) {
                sql.append(" AND lower(COALESCE(topic,'')) LIKE ? ");
                params.add("%" + rule.topic().strip().toLowerCase(Locale.ROOT) + "%");
            }
            sql.append(" ORDER BY id ASC ");

            List<Long> pool = new ArrayList<>(jdbc.queryForList(sql.toString(), Long.class, params.toArray()));
            pool.removeAll(chosenIds);
            if (pool.size() < rule.count()) {
                throw new AppException(HttpStatus.UNPROCESSABLE_ENTITY, "INSUFFICIENT_QUESTIONS_IN_BANK",
                        "Ngân hàng câu hỏi môn " + subj + " (loại " + qType + ", mức " + diff + ") chỉ có "
                                + pool.size() + " câu khả dụng, không đủ " + rule.count() + " câu theo ma trận.");
            }
            Collections.shuffle(pool, rng);
            BigDecimal pts = rule.pointsEach() != null ? rule.pointsEach() : new BigDecimal("0.25");
            for (int i = 0; i < rule.count(); i++) {
                Long qId = pool.get(i);
                chosenIds.add(qId);
                selectedItems.add(new ExamQuestionItemInput(qId, pts));
            }
        }

        BigDecimal totalPoints = resolveExamTotalPoints(selectedItems, req.totalPoints());
        String deptId = resolveDepartmentForSubject(subj, viewer.getId());
        String matrixJson;
        try {
            matrixJson = json.writeValueAsString(req.matrix());
        } catch (Exception e) {
            matrixJson = "[]";
        }

        Long examId = jdbc.queryForObject("""
                INSERT INTO qb_exams (
                    title, description, subject_id, grade, term_id, exam_type, duration_min,
                    total_points, visibility, status, generator_seed, matrix_json, owner_id, department_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OWNER', 'DRAFT', ?, ?::jsonb, ?, ?)
                RETURNING id
                """, Long.class,
                req.title().strip(), trimOrNull(req.description()), subj, (short) grade,
                req.termId(), exType, duration, totalPoints, seed, matrixJson, viewer.getId(), deptId);

        saveExamQuestionItems(examId, selectedItems, totalPoints);
        recordAudit(viewer, "QB_EXAM_GENERATE", "QB_EXAM", String.valueOf(examId),
                "{\"seed\":" + seed + ",\"questions\":" + selectedItems.size() + "}");
        return getExamDetail(viewer, examId);
    }

    @Transactional
    public ExamDetailDto updateExam(UserPrincipal viewer, long examId, UpsertExamRequest req) {
        requireStaffAcademic(viewer);
        ExamSummaryDto existing = loadExamSummaryOr404(examId);
        requireExamWrite(viewer, existing);

        String subj = req.subjectId().strip().toUpperCase(Locale.ROOT);
        requireSubjectExists(subj);
        String exType = req.examType().strip().toUpperCase(Locale.ROOT);
        if (!EXAM_TYPES.contains(exType)) {
            throw badRequest("INVALID_EXAM_TYPE", "Loại đề không hợp lệ.");
        }
        List<ExamQuestionItemInput> qInputs = req.questions() == null ? List.of() : req.questions();
        BigDecimal totalPts = qInputs.isEmpty()
                ? (req.totalPoints() != null ? req.totalPoints() : existing.totalPoints())
                : resolveExamTotalPoints(qInputs, req.totalPoints());
        long expectedVer = req.version() == null ? existing.version() : req.version();

        int updated = jdbc.update("""
                UPDATE qb_exams
                SET title = ?, description = ?, subject_id = ?, grade = ?, term_id = ?, exam_type = ?,
                    duration_min = ?, total_points = ?, file_id = COALESCE(?::uuid, file_id),
                    updated_at = now(), version = version + 1
                WHERE id = ? AND version = ? AND deleted_at IS NULL
                """,
                req.title().strip(), trimOrNull(req.description()), subj,
                (short) (req.grade() == null ? existing.grade() : req.grade()),
                req.termId(), exType,
                req.durationMin() == null ? existing.durationMin() : req.durationMin(),
                totalPts, req.fileId(), examId, expectedVer);
        if (updated == 0) {
            throw conflict("DATA_CONFLICT", "Đề ôn tập đã được cập nhật ở phiên khác. Vui lòng tải lại.");
        }
        if (!qInputs.isEmpty()) {
            jdbc.update("DELETE FROM qb_exam_questions WHERE exam_id = ?", examId);
            saveExamQuestionItems(examId, qInputs, totalPts);
        }
        recordAudit(viewer, "QB_EXAM_UPDATE", "QB_EXAM", String.valueOf(examId), "{}");
        return getExamDetail(viewer, examId);
    }

    @Transactional
    public void deleteExam(UserPrincipal viewer, long examId) {
        requireStaffAcademic(viewer);
        ExamSummaryDto existing = loadExamSummaryOr404(examId);
        requireExamWrite(viewer, existing);
        jdbc.update("UPDATE qb_exams SET deleted_at = now(), updated_at = now(), version = version + 1 WHERE id = ? AND deleted_at IS NULL", examId);
        recordAudit(viewer, "QB_EXAM_DELETE", "QB_EXAM", String.valueOf(examId), "{}");
    }

    @Transactional
    public ExamSummaryDto shareExam(UserPrincipal viewer, long examId) {
        requireStaffAcademic(viewer);
        ExamSummaryDto existing = loadExamSummaryOr404(examId);
        if (!Objects.equals(existing.ownerId(), viewer.getId()) && !isLeadership(viewer)) {
            throw forbidden("Chỉ giáo viên tạo đề mới được chia sẻ đề vào tổ chuyên môn.");
        }
        String deptId = existing.departmentId() != null ? existing.departmentId() : resolveDepartmentForSubject(existing.subjectId(), viewer.getId());
        jdbc.update("""
                UPDATE qb_exams
                SET visibility = CASE WHEN visibility = 'STUDENTS' THEN 'STUDENTS' ELSE 'DEPARTMENT' END,
                    status = 'SHARED',
                    department_id = ?,
                    updated_at = now(),
                    version = version + 1
                WHERE id = ? AND deleted_at IS NULL
                """, deptId, examId);
        recordAudit(viewer, "QB_EXAM_SHARE", "QB_EXAM", String.valueOf(examId), "{\"deptId\":\"" + deptId + "\"}");
        return loadExamSummaryOr404(examId);
    }

    @Transactional
    public ExamSummaryDto reviewExam(UserPrincipal viewer, long examId, ReviewDecisionRequest req) {
        requireStaffAcademic(viewer);
        ExamSummaryDto existing = loadExamSummaryOr404(examId);
        String deptId = existing.departmentId() != null ? existing.departmentId() : resolveDepartmentForSubject(existing.subjectId(), null);
        requireDeptReviewPermission(viewer, deptId);

        String action = req.action().strip().toUpperCase(Locale.ROOT);
        if ("APPROVE".equals(action)) {
            jdbc.update("""
                    UPDATE qb_exams
                    SET status = 'APPROVED',
                        visibility = CASE WHEN visibility = 'OWNER' THEN 'DEPARTMENT' ELSE visibility END,
                        reviewer_id = ?, reviewed_at = now(), review_notes = ?,
                        updated_at = now(), version = version + 1
                    WHERE id = ? AND deleted_at IS NULL
                    """, viewer.getId(), trimOrNull(req.reviewNotes()), examId);
        } else if ("REJECT".equals(action)) {
            jdbc.update("""
                    UPDATE qb_exams
                    SET status = 'DRAFT',
                        reviewer_id = ?, reviewed_at = now(), review_notes = ?,
                        updated_at = now(), version = version + 1
                    WHERE id = ? AND deleted_at IS NULL
                    """, viewer.getId(), trimOrNull(req.reviewNotes()), examId);
        } else {
            throw badRequest("INVALID_REVIEW_ACTION", "Hành động duyệt phải là APPROVE hoặc REJECT.");
        }
        recordAudit(viewer, "QB_EXAM_REVIEW", "QB_EXAM", String.valueOf(examId), "{\"action\":\"" + action + "\"}");
        return loadExamSummaryOr404(examId);
    }

    @Transactional(readOnly = true)
    public List<ExamAssignmentDto> listAssignments(UserPrincipal viewer, long examId) {
        requireStaffAcademic(viewer);
        loadExamSummaryOr404(examId);
        return listAssignmentsInternal(examId);
    }

    @Transactional
    public List<ExamAssignmentDto> assignExamToClasses(UserPrincipal viewer, long examId, AssignExamRequest req) {
        requireStaffAcademic(viewer);
        ExamSummaryDto exam = loadExamSummaryOr404(examId);
        if (exam.questionCount() <= 0) {
            throw badRequest("EMPTY_EXAM_QUESTIONS", "Đề ôn tập chưa có câu hỏi nào nên không thể giao bài trực tuyến cho lớp.");
        }
        Instant now = Instant.now();
        if (!req.closeAt().isAfter(req.openAt())) {
            throw badRequest("INVALID_WINDOW", "Thời điểm đóng đề (closeAt) phải sau thời điểm mở đề (openAt).");
        }
        if (!req.closeAt().isAfter(now)) {
            throw badRequest("ASSIGNMENT_WINDOW_CLOSED", "Thời điểm đóng đề (closeAt) đã qua, không thể giao đợt bài đã đóng.");
        }
        int maxAtt = req.maxAttempts() == null ? 1 : req.maxAttempts();
        boolean shufQ = req.shuffleQuestions() == null || req.shuffleQuestions();
        boolean shufO = req.shuffleOptions() == null || req.shuffleOptions();

        for (Long classId : req.classIds()) {
            List<Map<String, Object>> classRows = jdbc.queryForList("""
                    SELECT c.id, c.grade_level, ay.end_date, ay.is_current
                    FROM classes c
                    JOIN academic_years ay ON ay.id = c.academic_year_id
                    WHERE c.id = ?
                    """, classId);
            if (classRows.isEmpty()) {
                throw notFound("CLASS_NOT_FOUND", "Không tìm thấy lớp học id=" + classId);
            }
            java.sql.Date endDate = (java.sql.Date) classRows.getFirst().get("end_date");
            if (endDate != null && endDate.toLocalDate().isBefore(java.time.LocalDate.now())) {
                throw conflict("CLASS_CLOSED", "Lớp học thuộc năm học đã kết thúc/đóng sổ, không thể giao đề mới.");
            }
            if (!isLeadershipOrGiaoVu(viewer) && !teachesClass(viewer.getId(), classId)) {
                throw forbidden("Bạn không được phân công giảng dạy lớp này để giao đề.");
            }
            jdbc.update("""
                    INSERT INTO qb_exam_assignments (exam_id, class_id, open_at, close_at, max_attempts, shuffle_questions, shuffle_options, assigned_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT (exam_id, class_id) DO UPDATE SET
                        open_at = EXCLUDED.open_at,
                        close_at = EXCLUDED.close_at,
                        max_attempts = EXCLUDED.max_attempts,
                        shuffle_questions = EXCLUDED.shuffle_questions,
                        shuffle_options = EXCLUDED.shuffle_options,
                        assigned_by = EXCLUDED.assigned_by
                    """,
                    examId, classId, Timestamp.from(req.openAt()), Timestamp.from(req.closeAt()),
                    (short) maxAtt, shufQ, shufO, viewer.getId());
        }
        jdbc.update("UPDATE qb_exams SET visibility = 'STUDENTS', updated_at = now() WHERE id = ?", examId);
        recordAudit(viewer, "QB_EXAM_ASSIGN", "QB_EXAM", String.valueOf(examId),
                "{\"classes\":" + req.classIds().size() + "}");
        return listAssignmentsInternal(examId);
    }

    @Transactional
    public void deleteAssignment(UserPrincipal viewer, long assignmentId) {
        requireStaffAcademic(viewer);
        jdbc.update("DELETE FROM qb_exam_assignments WHERE id = ?", assignmentId);
    }

    // =========================================================================
    // 3. STUDENT TIMED ATTEMPTS, AUTO-SUBMIT & GRADING (NHD-04, NHD-06, NH-07/08)
    // =========================================================================

    @Transactional
    public List<StudentAssignedExamDto> listStudentAssignments(UserPrincipal viewer, String subjectId) {
        Long studentId = requireStudentSelf(viewer);
        expireOverdueAttemptsForStudent(studentId);

        List<Long> activeClassIds = jdbc.queryForList("""
                SELECT e.class_id
                FROM enrollments e
                JOIN academic_years ay ON ay.id = e.academic_year_id
                WHERE e.student_id = ? AND e.status = 'STUDYING'
                ORDER BY ay.is_current DESC, ay.start_date DESC
                """, Long.class, studentId);
        if (activeClassIds.isEmpty()) {
            return List.of();
        }
        Long currentClassId = activeClassIds.getFirst();

        StringBuilder sql = new StringBuilder("""
                SELECT a.id AS assignment_id, a.exam_id, a.class_id, c.name AS class_name,
                       a.open_at, a.close_at, a.max_attempts,
                       e.title, e.description, e.subject_id, s.name AS subject_name,
                       e.exam_type, e.duration_min, e.total_points, e.file_id,
                       (SELECT count(*) FROM qb_exam_questions eq WHERE eq.exam_id = e.id) AS q_cnt,
                       (SELECT count(*) FROM qb_attempts att WHERE att.exam_id = e.id AND att.student_id = ? AND att.status IN ('SUBMITTED','GRADED')) AS used_cnt,
                       (SELECT att.id FROM qb_attempts att WHERE att.exam_id = e.id AND att.student_id = ? AND att.status = 'IN_PROGRESS' LIMIT 1) AS active_att_id,
                       (SELECT max(COALESCE(att.final_score, att.auto_score)) FROM qb_attempts att WHERE att.exam_id = e.id AND att.student_id = ? AND att.status IN ('SUBMITTED','GRADED')) AS best_score
                FROM qb_exam_assignments a
                JOIN qb_exams e ON e.id = a.exam_id AND e.deleted_at IS NULL
                JOIN subjects s ON s.id = e.subject_id
                JOIN classes c ON c.id = a.class_id
                WHERE a.class_id = ?
                """);
        List<Object> params = new ArrayList<>(List.of(studentId, studentId, studentId, currentClassId));
        if (subjectId != null && !subjectId.isBlank()) {
            sql.append(" AND e.subject_id = ? ");
            params.add(subjectId.strip().toUpperCase(Locale.ROOT));
        }
        sql.append(" ORDER BY a.open_at DESC, a.id DESC ");

        Instant now = Instant.now();
        return jdbc.query(sql.toString(), (rs, i) -> {
            Instant openAt = rs.getTimestamp("open_at").toInstant();
            Instant closeAt = rs.getTimestamp("close_at").toInstant();
            String winStatus = now.isBefore(openAt) ? "UPCOMING" : (now.isAfter(closeAt) ? "CLOSED" : "OPEN");
            return new StudentAssignedExamDto(
                    rs.getLong("assignment_id"),
                    rs.getLong("exam_id"),
                    rs.getString("title"),
                    rs.getString("description"),
                    rs.getString("subject_id"),
                    rs.getString("subject_name"),
                    rs.getString("exam_type"),
                    rs.getInt("duration_min"),
                    rs.getBigDecimal("total_points"),
                    rs.getInt("q_cnt"),
                    rs.getObject("file_id", UUID.class),
                    rs.getLong("class_id"),
                    rs.getString("class_name"),
                    openAt,
                    closeAt,
                    winStatus,
                    rs.getInt("max_attempts"),
                    rs.getInt("used_cnt"),
                    rs.getObject("active_att_id") == null ? null : rs.getLong("active_att_id"),
                    rs.getBigDecimal("best_score")
            );
        }, params.toArray());
    }

    @Transactional
    public AttemptDetailDto startOrResumeAttempt(UserPrincipal viewer, long assignmentId) {
        Long studentId = requireStudentSelf(viewer);
        // Khóa dòng học sinh để tuần tự hóa 2 tab mở cùng một lượt làm bài đồng thời
        jdbc.queryForList("SELECT id FROM students WHERE id = ? FOR UPDATE", Long.class, studentId);
        expireOverdueAttemptsForStudent(studentId);

        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT a.*, e.duration_min, e.deleted_at AS exam_deleted,
                       (SELECT count(*) FROM qb_exam_questions eq WHERE eq.exam_id = e.id) AS q_cnt
                FROM qb_exam_assignments a
                JOIN qb_exams e ON e.id = a.exam_id
                WHERE a.id = ?
                """, assignmentId);
        if (rows.isEmpty() || rows.getFirst().get("exam_deleted") != null) {
            throw notFound("ASSIGNMENT_NOT_FOUND", "Không tìm thấy đợt giao đề ôn tập.");
        }
        Map<String, Object> asg = rows.getFirst();
        long classId = ((Number) asg.get("class_id")).longValue();
        long examId = ((Number) asg.get("exam_id")).longValue();
        int durationMin = ((Number) asg.get("duration_min")).intValue();
        int maxAttempts = ((Number) asg.get("max_attempts")).intValue();
        int qCnt = ((Number) asg.get("q_cnt")).intValue();
        Instant openAt = ((Timestamp) asg.get("open_at")).toInstant();
        Instant closeAt = ((Timestamp) asg.get("close_at")).toInstant();

        Integer enrolled = jdbc.queryForObject("""
                SELECT count(*) FROM enrollments WHERE student_id = ? AND class_id = ? AND status = 'STUDYING'
                """, Integer.class, studentId, classId);
        if (enrolled == null || enrolled == 0) {
            throw forbidden("Đề ôn tập này được giao cho lớp khác, bạn không có quyền làm bài.");
        }
        if (qCnt <= 0) {
            throw conflict("EMPTY_EXAM_QUESTIONS", "Đề ôn tập chưa có câu hỏi nào để làm bài.");
        }

        Instant now = Instant.now();

        // Resume active non-expired attempt if present (finalize if assignment was closed early)
        List<Map<String, Object>> inProgress = jdbc.queryForList("""
                SELECT id, expires_at FROM qb_attempts
                WHERE exam_id = ? AND student_id = ? AND status = 'IN_PROGRESS'
                ORDER BY id DESC LIMIT 1 FOR UPDATE
                """, examId, studentId);
        if (!inProgress.isEmpty()) {
            long activeId = ((Number) inProgress.getFirst().get("id")).longValue();
            Instant attExpires = ((Timestamp) inProgress.getFirst().get("expires_at")).toInstant();
            Instant effDeadline = closeAt.isBefore(attExpires) ? closeAt : attExpires;
            if (now.isAfter(effDeadline)) {
                finalizeAndGradeAttempt(activeId, effDeadline);
            } else {
                return buildAttemptDetail(activeId, false);
            }
        }

        if (now.isBefore(openAt)) {
            throw conflict("ASSIGNMENT_NOT_OPEN_YET", "Đề ôn tập chưa tới giờ mở làm bài.");
        }
        if (!now.isBefore(closeAt)) {
            throw conflict("ASSIGNMENT_CLOSED", "Đề ôn tập đã hết hạn đóng bài.");
        }

        Integer usedCount = jdbc.queryForObject("""
                SELECT count(*) FROM qb_attempts WHERE exam_id = ? AND student_id = ?
                """, Integer.class, examId, studentId);
        int nextNo = (usedCount == null ? 0 : usedCount) + 1;
        if (nextNo > maxAttempts) {
            throw conflict("MAX_ATTEMPTS_EXCEEDED", "Bạn đã sử dụng hết số lượt làm bài cho phép (" + maxAttempts + " lượt).");
        }

        Instant durationEnd = now.plusSeconds(durationMin * 60L);
        Instant expiresAt = durationEnd.isBefore(closeAt) ? durationEnd : closeAt;
        long shuffleSeed = Objects.hash(examId, studentId, nextNo, now.toEpochMilli());

        Long attemptId = jdbc.queryForObject("""
                INSERT INTO qb_attempts (exam_id, assignment_id, student_id, attempt_no, started_at, expires_at, shuffle_seed, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'IN_PROGRESS')
                RETURNING id
                """, Long.class, examId, assignmentId, studentId, (short) nextNo,
                Timestamp.from(now), Timestamp.from(expiresAt), shuffleSeed);

        jdbc.update("""
                INSERT INTO qb_attempt_answers (attempt_id, question_id)
                SELECT ?, eq.question_id
                FROM qb_exam_questions eq
                WHERE eq.exam_id = ?
                ORDER BY eq.ordinal ASC
                """, attemptId, examId);

        return buildAttemptDetail(attemptId, false);
    }

    @Transactional
    public AttemptDetailDto getAttempt(UserPrincipal viewer, long attemptId) {
        Map<String, Object> att = loadAttemptRowForUpdateOr404(attemptId);
        long studentId = ((Number) att.get("student_id")).longValue();
        verifyAttemptReadAccess(viewer, studentId);

        boolean autoSubmitted = false;
        if ("IN_PROGRESS".equals(att.get("status"))) {
            Instant effDeadline = effectiveAttemptDeadline(att);
            if (Instant.now().isAfter(effDeadline)) {
                finalizeAndGradeAttempt(attemptId, effDeadline);
                autoSubmitted = true;
            }
        }
        return buildAttemptDetail(attemptId, autoSubmitted);
    }

    @Transactional
    public AttemptDetailDto saveDraftAnswers(UserPrincipal viewer, long attemptId, SaveAnswersRequest req) {
        Long studentId = requireStudentSelf(viewer);
        Map<String, Object> att = loadAttemptRowForUpdateOr404(attemptId);
        if (((Number) att.get("student_id")).longValue() != studentId) {
            throw forbidden("Bạn không thể lưu bài làm của học sinh khác.");
        }
        if (!"IN_PROGRESS".equals(att.get("status"))) {
            throw conflict("ATTEMPT_ALREADY_SUBMITTED", "Bài làm đã nộp, không thể chỉnh sửa đáp án.");
        }
        Instant effDeadline = effectiveAttemptDeadline(att);
        if (Instant.now().isAfter(effDeadline)) {
            // Hết giờ phía server: tự động nộp với các đáp án đã lưu trước đó, bỏ qua dữ liệu gửi trễ
            finalizeAndGradeAttempt(attemptId, effDeadline);
            return buildAttemptDetail(attemptId, true);
        }

        upsertDraftAnswers(attemptId, req == null ? null : req.answers());
        return buildAttemptDetail(attemptId, false);
    }

    @Transactional
    public AttemptDetailDto submitAttempt(UserPrincipal viewer, long attemptId, SaveAnswersRequest req) {
        Long studentId = requireStudentSelf(viewer);
        Map<String, Object> att = loadAttemptRowForUpdateOr404(attemptId);
        if (((Number) att.get("student_id")).longValue() != studentId) {
            throw forbidden("Bạn không thể nộp bài làm của học sinh khác.");
        }
        if (!"IN_PROGRESS".equals(att.get("status"))) {
            throw conflict("ATTEMPT_ALREADY_SUBMITTED", "Bài làm đã được nộp trước đó, không thể nộp hoặc sửa lại.");
        }

        Instant now = Instant.now();
        Instant effDeadline = effectiveAttemptDeadline(att);
        // Dung sai trễ mạng 2 giây khi học sinh bấm Nộp đúng giây 00:00 hết giờ
        boolean withinSubmitGrace = !now.isAfter(effDeadline.plusSeconds(2));
        boolean timedOut = now.isAfter(effDeadline);
        if (withinSubmitGrace && req != null && req.answers() != null && !req.answers().isEmpty()) {
            upsertDraftAnswers(attemptId, req.answers());
        }
        finalizeAndGradeAttempt(attemptId, timedOut ? effDeadline : now);
        return buildAttemptDetail(attemptId, timedOut && !withinSubmitGrace);
    }

    @Transactional
    public List<AttemptSummaryRowDto> listExamAttempts(UserPrincipal viewer, long examId, Long classId, String status) {
        requireStaffAcademic(viewer);
        loadExamSummaryOr404(examId);
        expireOverdueAttemptsForExam(examId);
        StringBuilder sql = new StringBuilder("""
                SELECT att.id AS attempt_id, att.exam_id, att.student_id, st.student_code, u.full_name AS student_name,
                       asg.class_id, c.name AS class_name, att.attempt_no, att.started_at, att.submitted_at,
                       att.status, att.auto_score, att.manual_score, att.final_score,
                       (SELECT count(*) FROM qb_attempt_answers aa JOIN qb_questions q ON q.id = aa.question_id
                        WHERE aa.attempt_id = att.id AND q.type = 'ESSAY' AND aa.score IS NULL) AS pending_cnt
                FROM qb_attempts att
                JOIN students st ON st.id = att.student_id
                JOIN users u ON u.id = st.id
                LEFT JOIN qb_exam_assignments asg ON asg.id = att.assignment_id
                LEFT JOIN classes c ON c.id = asg.class_id
                WHERE att.exam_id = ?
                """);
        List<Object> params = new ArrayList<>(List.of(examId));
        if (classId != null) {
            sql.append(" AND asg.class_id = ? ");
            params.add(classId);
        }
        if (status != null && !status.isBlank()) {
            sql.append(" AND att.status = ? ");
            params.add(status.strip().toUpperCase(Locale.ROOT));
        }
        sql.append(" ORDER BY att.submitted_at DESC NULLS LAST, att.id DESC ");
        return jdbc.query(sql.toString(), this::mapAttemptSummaryRow, params.toArray());
    }

    @Transactional
    public AttemptDetailDto gradeEssayAttempt(UserPrincipal viewer, long attemptId, GradeAttemptRequest req) {
        requireStaffAcademic(viewer);
        Map<String, Object> att = loadAttemptRowForUpdateOr404(attemptId);
        if ("IN_PROGRESS".equals(att.get("status"))) {
            Instant effDeadline = effectiveAttemptDeadline(att);
            if (Instant.now().isAfter(effDeadline)) {
                finalizeAndGradeAttempt(attemptId, effDeadline);
                att = loadAttemptRowForUpdateOr404(attemptId);
            } else {
                throw conflict("ATTEMPT_STILL_IN_PROGRESS", "Học sinh chưa nộp bài, chưa thể chấm tự luận.");
            }
        }
        long examId = ((Number) att.get("exam_id")).longValue();
        Map<Long, BigDecimal> maxPtsByQ = new LinkedHashMap<>();
        jdbc.query("""
                SELECT eq.question_id, eq.points
                FROM qb_exam_questions eq
                JOIN qb_questions q ON q.id = eq.question_id
                WHERE eq.exam_id = ? AND q.type = 'ESSAY'
                """, rs -> {
            maxPtsByQ.put(rs.getLong("question_id"), rs.getBigDecimal("points"));
        }, examId);

        for (EssayGradeItemInput g : req.grades()) {
            BigDecimal maxPts = maxPtsByQ.get(g.questionId());
            if (maxPts == null) {
                throw badRequest("NOT_AN_ESSAY_QUESTION", "Câu hỏi id=" + g.questionId() + " không phải câu tự luận của đề này.");
            }
            if (g.score().compareTo(BigDecimal.ZERO) < 0 || g.score().compareTo(maxPts) > 0) {
                throw badRequest("SCORE_OUT_OF_RANGE", "Điểm chấm câu tự luận phải nằm trong khoảng 0 đến " + maxPts + ".");
            }
            boolean full = g.score().compareTo(maxPts) == 0;
            jdbc.update("""
                    UPDATE qb_attempt_answers
                    SET score = ?, is_correct = ?, teacher_comment = ?, graded_by = ?, graded_at = now()
                    WHERE attempt_id = ? AND question_id = ?
                    """, g.score().setScale(2, RoundingMode.HALF_UP), full, trimOrNull(g.teacherComment()),
                    viewer.getId(), attemptId, g.questionId());
        }

        recomputeAttemptTotalsAfterManualGrading(attemptId);
        recordAudit(viewer, "QB_ATTEMPT_GRADE_ESSAY", "QB_ATTEMPT", String.valueOf(attemptId), "{}");
        return buildAttemptDetail(attemptId, false);
    }

    // =========================================================================
    // 4. STATISTICS & STUDENT PRACTICE PROGRESS (NHD-05)
    // =========================================================================

    @Transactional
    public ExamStatisticsDto getExamStatistics(UserPrincipal viewer, long examId, Long classId) {
        requireStaffAcademic(viewer);
        ExamSummaryDto exam = loadExamSummaryOr404(examId);
        expireOverdueAttemptsForExam(examId);

        StringBuilder attSql = new StringBuilder("""
                SELECT att.id, att.status, COALESCE(att.final_score, att.auto_score) AS eff_score
                FROM qb_attempts att
                LEFT JOIN qb_exam_assignments asg ON asg.id = att.assignment_id
                WHERE att.exam_id = ? AND att.status IN ('SUBMITTED', 'GRADED')
                """);
        List<Object> params = new ArrayList<>(List.of(examId));
        if (classId != null) {
            attSql.append(" AND (asg.class_id = ? OR EXISTS (SELECT 1 FROM enrollments en WHERE en.student_id = att.student_id AND en.class_id = ?)) ");
            params.add(classId);
            params.add(classId);
        }

        List<Map<String, Object>> attRows = jdbc.queryForList(attSql.toString(), params.toArray());
        int totalSub = attRows.size();
        int gradedCnt = 0;
        int pendingCnt = 0;
        List<Double> scores = new ArrayList<>();
        double maxTotalPts = exam.totalPoints().doubleValue() > 0 ? exam.totalPoints().doubleValue() : 10.0;

        int[] bucketCounts = new int[10];
        int passCnt = 0;

        for (Map<String, Object> r : attRows) {
            String st = String.valueOf(r.get("status"));
            if ("GRADED".equals(st)) gradedCnt++; else pendingCnt++;
            BigDecimal scBd = (BigDecimal) r.get("eff_score");
            if (scBd != null) {
                double sc = scBd.doubleValue();
                scores.add(sc);
                double on10 = (sc / maxTotalPts) * 10.0;
                int bIdx = Math.clamp((int) Math.floor(on10), 0, 9);
                bucketCounts[bIdx]++;
                if (on10 >= 5.0) passCnt++;
            }
        }

        List<ScoreBucketDto> spectrum = new ArrayList<>(10);
        for (int b = 0; b < 10; b++) {
            spectrum.add(new ScoreBucketDto(b + "-" + (b + 1), b, b + 1, bucketCounts[b]));
        }

        Double avg = null, median = null, min = null, max = null, passRate = null;
        if (!scores.isEmpty()) {
            Collections.sort(scores);
            min = round2(scores.getFirst());
            max = round2(scores.getLast());
            avg = round2(scores.stream().mapToDouble(Double::doubleValue).average().orElse(0.0));
            int mid = scores.size() / 2;
            median = round2(scores.size() % 2 == 1 ? scores.get(mid) : (scores.get(mid - 1) + scores.get(mid)) / 2.0);
            passRate = round1((passCnt * 100.0) / scores.size());
        }

        StringBuilder qStatSql = new StringBuilder("""
                SELECT eq.question_id, eq.ordinal, eq.points, q.type, q.difficulty, q.topic,
                       count(aa.attempt_id) FILTER (WHERE aa.answer IS NOT NULL AND aa.answer <> '') AS answered_cnt,
                       count(aa.attempt_id) FILTER (WHERE aa.is_correct = TRUE) AS correct_cnt,
                       count(aa.attempt_id) AS total_att_cnt,
                       avg(COALESCE(aa.score, 0)) AS avg_earned
                FROM qb_exam_questions eq
                JOIN qb_questions q ON q.id = eq.question_id
                LEFT JOIN (
                    SELECT ans.*
                    FROM qb_attempt_answers ans
                    JOIN qb_attempts att ON att.id = ans.attempt_id
                    LEFT JOIN qb_exam_assignments asg ON asg.id = att.assignment_id
                    WHERE att.exam_id = ? AND att.status IN ('SUBMITTED', 'GRADED')
                """);
        List<Object> qParams = new ArrayList<>(List.of(examId));
        if (classId != null) {
            qStatSql.append(" AND (asg.class_id = ? OR EXISTS (SELECT 1 FROM enrollments en WHERE en.student_id = att.student_id AND en.class_id = ?)) ");
            qParams.add(classId);
            qParams.add(classId);
        }
        qStatSql.append("""
                ) aa ON aa.question_id = eq.question_id
                WHERE eq.exam_id = ?
                GROUP BY eq.question_id, eq.ordinal, eq.points, q.type, q.difficulty, q.topic
                ORDER BY eq.ordinal ASC
                """);
        qParams.add(examId);

        List<QuestionAccuracyDto> qStats = jdbc.query(qStatSql.toString(), (rs, i) -> {
            int denom = rs.getInt("total_att_cnt");
            int corr = rs.getInt("correct_cnt");
            BigDecimal avgEarned = rs.getBigDecimal("avg_earned");
            return new QuestionAccuracyDto(
                    rs.getLong("question_id"),
                    rs.getInt("ordinal"),
                    rs.getString("type"),
                    rs.getString("difficulty"),
                    rs.getString("topic"),
                    rs.getBigDecimal("points"),
                    rs.getInt("answered_cnt"),
                    corr,
                    denom == 0 ? 0.0 : round1((corr * 100.0) / denom),
                    avgEarned == null ? 0.0 : round2(avgEarned.doubleValue())
            );
        }, qParams.toArray());

        return new ExamStatisticsDto(
                examId, exam.title(), exam.subjectId(), exam.totalPoints(), classId,
                totalSub, gradedCnt, pendingCnt, avg, median, min, max, passRate, spectrum, qStats
        );
    }

    @Transactional(readOnly = true)
    public StudentPracticeProgressDto getMyProgress(UserPrincipal viewer, String subjectId) {
        Long studentId = requireStudentSelf(viewer);
        return getStudentProgressInternal(studentId, subjectId);
    }

    @Transactional(readOnly = true)
    public StudentPracticeProgressDto getStudentProgress(UserPrincipal viewer, long studentId, String subjectId) {
        verifyStudentProgressReadAccess(viewer, studentId);
        return getStudentProgressInternal(studentId, subjectId);
    }

    // =========================================================================
    // INTERNAL HELPERS
    // =========================================================================

    private StudentPracticeProgressDto getStudentProgressInternal(long studentId, String subjectFilter) {
        List<Map<String, Object>> stRows = jdbc.queryForList("""
                SELECT st.id, st.student_code, u.full_name,
                       (SELECT c.name FROM enrollments e JOIN classes c ON c.id = e.class_id
                        JOIN academic_years ay ON ay.id = e.academic_year_id
                        WHERE e.student_id = st.id ORDER BY ay.is_current DESC, ay.start_date DESC LIMIT 1) AS class_name,
                       (SELECT e.class_id FROM enrollments e JOIN academic_years ay ON ay.id = e.academic_year_id
                        WHERE e.student_id = st.id ORDER BY ay.is_current DESC, ay.start_date DESC LIMIT 1) AS class_id
                FROM students st JOIN users u ON u.id = st.id
                WHERE st.id = ?
                """, studentId);
        if (stRows.isEmpty()) {
            throw notFound("STUDENT_NOT_FOUND", "Không tìm thấy học sinh.");
        }
        Map<String, Object> st = stRows.getFirst();
        Long classId = st.get("class_id") == null ? -1L : ((Number) st.get("class_id")).longValue();

        String subjFilterUpper = (subjectFilter == null || subjectFilter.isBlank()) ? "" : subjectFilter.strip().toUpperCase(Locale.ROOT);

        List<SubjectProgressDto> bySubj = jdbc.query("""
                SELECT s.id AS subject_id, s.name AS subject_name,
                       (SELECT count(DISTINCT asg.exam_id) FROM qb_exam_assignments asg JOIN qb_exams ex ON ex.id = asg.exam_id
                        WHERE asg.class_id = ? AND ex.subject_id = s.id AND ex.deleted_at IS NULL) AS assigned_cnt,
                       count(DISTINCT att.exam_id) FILTER (WHERE att.status IN ('SUBMITTED','GRADED')) AS completed_exams,
                       count(att.id) FILTER (WHERE att.status IN ('SUBMITTED','GRADED')) AS att_cnt,
                       avg((COALESCE(att.final_score, att.auto_score) / NULLIF(ex2.total_points, 0)) * 10.0)
                           FILTER (WHERE att.status IN ('SUBMITTED','GRADED') AND COALESCE(att.final_score, att.auto_score) IS NOT NULL) AS avg_10
                FROM subjects s
                LEFT JOIN qb_exams ex2 ON ex2.subject_id = s.id AND ex2.deleted_at IS NULL
                LEFT JOIN qb_attempts att ON att.exam_id = ex2.id AND att.student_id = ?
                WHERE (? = '' OR s.id = ?)
                GROUP BY s.id, s.name
                HAVING count(att.id) > 0 OR (SELECT count(*) FROM qb_exam_assignments asg JOIN qb_exams ex ON ex.id = asg.exam_id WHERE asg.class_id = ? AND ex.subject_id = s.id AND ex.deleted_at IS NULL) > 0
                ORDER BY s.id ASC
                """, (rs, i) -> {
            BigDecimal a10 = rs.getBigDecimal("avg_10");
            return new SubjectProgressDto(
                    rs.getString("subject_id"),
                    rs.getString("subject_name"),
                    rs.getInt("assigned_cnt"),
                    rs.getInt("completed_exams"),
                    rs.getInt("att_cnt"),
                    a10 == null ? null : round2(a10.doubleValue())
            );
        }, classId, studentId, subjFilterUpper, subjFilterUpper, classId);

        int assignedTotal = bySubj.stream().mapToInt(SubjectProgressDto::assignedCount).sum();
        int completedTotal = bySubj.stream().mapToInt(SubjectProgressDto::completedExamsCount).sum();
        int totalAtt = bySubj.stream().mapToInt(SubjectProgressDto::attemptsCount).sum();
        double compRate = assignedTotal == 0 ? (completedTotal > 0 ? 100.0 : 0.0)
                : round1(Math.min(100.0, (completedTotal * 100.0) / assignedTotal));

        List<Double> subjAvgs = bySubj.stream().map(SubjectProgressDto::averageScoreOn10).filter(Objects::nonNull).toList();
        Double overallAvg = subjAvgs.isEmpty() ? null : round2(subjAvgs.stream().mapToDouble(Double::doubleValue).average().orElse(0.0));

        List<WeakTopicDto> weakTopics = jdbc.query("""
                SELECT q.subject_id, COALESCE(q.topic, 'Chuyên đề chung') AS topic,
                       count(aa.question_id) AS q_cnt,
                       (count(aa.question_id) FILTER (WHERE aa.is_correct = TRUE) * 100.0) / count(aa.question_id) AS acc_pct
                FROM qb_attempt_answers aa
                JOIN qb_attempts att ON att.id = aa.attempt_id
                JOIN qb_questions q ON q.id = aa.question_id
                WHERE att.student_id = ? AND att.status IN ('SUBMITTED', 'GRADED')
                  AND q.type <> 'ESSAY'
                  AND (? = '' OR q.subject_id = ?)
                GROUP BY q.subject_id, COALESCE(q.topic, 'Chuyên đề chung')
                HAVING count(aa.question_id) >= 2
                   AND (count(aa.question_id) FILTER (WHERE aa.is_correct = TRUE) * 100.0) / count(aa.question_id) < 60.0
                ORDER BY acc_pct ASC, q_cnt DESC
                LIMIT 8
                """, (rs, i) -> new WeakTopicDto(
                rs.getString("subject_id"),
                rs.getString("topic"),
                rs.getInt("q_cnt"),
                round1(rs.getDouble("acc_pct"))
        ), studentId, subjFilterUpper, subjFilterUpper);

        List<AttemptSummaryRowDto> recent = jdbc.query("""
                SELECT att.id AS attempt_id, att.exam_id, att.student_id, st.student_code, u.full_name AS student_name,
                       asg.class_id, c.name AS class_name, att.attempt_no, att.started_at, att.submitted_at,
                       att.status, att.auto_score, att.manual_score, att.final_score,
                       (SELECT count(*) FROM qb_attempt_answers aa JOIN qb_questions q ON q.id = aa.question_id
                        WHERE aa.attempt_id = att.id AND q.type = 'ESSAY' AND aa.score IS NULL) AS pending_cnt
                FROM qb_attempts att
                JOIN qb_exams ex ON ex.id = att.exam_id
                JOIN students st ON st.id = att.student_id
                JOIN users u ON u.id = st.id
                LEFT JOIN qb_exam_assignments asg ON asg.id = att.assignment_id
                LEFT JOIN classes c ON c.id = asg.class_id
                WHERE att.student_id = ? AND (? = '' OR ex.subject_id = ?)
                ORDER BY COALESCE(att.submitted_at, att.started_at) DESC, att.id DESC
                LIMIT 15
                """, this::mapAttemptSummaryRow, studentId, subjFilterUpper, subjFilterUpper);

        return new StudentPracticeProgressDto(
                studentId,
                String.valueOf(st.get("student_code")),
                String.valueOf(st.get("full_name")),
                st.get("class_name") == null ? null : String.valueOf(st.get("class_name")),
                assignedTotal,
                completedTotal,
                totalAtt,
                compRate,
                overallAvg,
                bySubj,
                weakTopics,
                recent
        );
    }

    private void expireOverdueAttemptsForStudent(long studentId) {
        List<Map<String, Object>> overdue = jdbc.queryForList("""
                SELECT att.id, LEAST(att.expires_at, COALESCE(asg.close_at, att.expires_at)) AS eff_exp
                FROM qb_attempts att
                LEFT JOIN qb_exam_assignments asg ON asg.id = att.assignment_id
                WHERE att.student_id = ? AND att.status = 'IN_PROGRESS'
                  AND LEAST(att.expires_at, COALESCE(asg.close_at, att.expires_at)) < now()
                FOR UPDATE OF att
                """, studentId);
        for (Map<String, Object> r : overdue) {
            finalizeAndGradeAttempt(((Number) r.get("id")).longValue(), ((Timestamp) r.get("eff_exp")).toInstant());
        }
    }

    private void expireOverdueAttemptsForExam(long examId) {
        List<Map<String, Object>> overdue = jdbc.queryForList("""
                SELECT att.id, LEAST(att.expires_at, COALESCE(asg.close_at, att.expires_at)) AS eff_exp
                FROM qb_attempts att
                LEFT JOIN qb_exam_assignments asg ON asg.id = att.assignment_id
                WHERE att.exam_id = ? AND att.status = 'IN_PROGRESS'
                  AND LEAST(att.expires_at, COALESCE(asg.close_at, att.expires_at)) < now()
                FOR UPDATE OF att
                """, examId);
        for (Map<String, Object> r : overdue) {
            finalizeAndGradeAttempt(((Number) r.get("id")).longValue(), ((Timestamp) r.get("eff_exp")).toInstant());
        }
    }

    private Instant effectiveAttemptDeadline(Map<String, Object> att) {
        Instant expiresAt = ((Timestamp) att.get("expires_at")).toInstant();
        if (att.get("assignment_id") == null) {
            return expiresAt;
        }
        List<Timestamp> closeTs = jdbc.queryForList(
                "SELECT close_at FROM qb_exam_assignments WHERE id = ?",
                Timestamp.class, ((Number) att.get("assignment_id")).longValue());
        if (!closeTs.isEmpty() && closeTs.getFirst() != null) {
            Instant closeAt = closeTs.getFirst().toInstant();
            if (closeAt.isBefore(expiresAt)) {
                return closeAt;
            }
        }
        return expiresAt;
    }

    private void upsertDraftAnswers(long attemptId, List<AnswerItemInput> answers) {
        if (answers == null || answers.isEmpty()) return;
        Map<Long, AnswerItemInput> dedup = new LinkedHashMap<>();
        for (AnswerItemInput item : answers) {
            if (item != null && item.questionId() != null) {
                dedup.put(item.questionId(), item);
            }
        }
        List<AnswerItemInput> ordered = new ArrayList<>(dedup.values());
        ordered.sort(Comparator.comparingLong(AnswerItemInput::questionId));
        jdbc.batchUpdate("""
                UPDATE qb_attempt_answers
                SET answer = ?
                WHERE attempt_id = ? AND question_id = ?
                """, ordered, ordered.size(), (PreparedStatement ps, AnswerItemInput item) -> {
            if (item.answer() == null) ps.setNull(1, Types.VARCHAR); else ps.setString(1, item.answer());
            ps.setLong(2, attemptId);
            ps.setLong(3, item.questionId());
        });
    }

    private void finalizeAndGradeAttempt(long attemptId, Instant submittedAt) {
        Map<String, Object> att = loadAttemptRowOr404(attemptId);
        long examId = ((Number) att.get("exam_id")).longValue();

        List<Map<String, Object>> items = jdbc.queryForList("""
                SELECT eq.question_id, eq.points, q.type, q.answer_key, aa.answer
                FROM qb_exam_questions eq
                JOIN qb_questions q ON q.id = eq.question_id
                LEFT JOIN qb_attempt_answers aa ON aa.attempt_id = ? AND aa.question_id = eq.question_id
                WHERE eq.exam_id = ?
                ORDER BY eq.ordinal ASC
                """, attemptId, examId);

        BigDecimal autoScore = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        boolean hasEssay = false;

        for (Map<String, Object> it : items) {
            long qId = ((Number) it.get("question_id")).longValue();
            BigDecimal pts = toBd(it.get("points"));
            String qType = String.valueOf(it.get("type"));
            String ansKey = it.get("answer_key") == null ? "" : String.valueOf(it.get("answer_key"));
            String stAns = it.get("answer") == null ? null : String.valueOf(it.get("answer"));

            if ("ESSAY".equals(qType)) {
                hasEssay = true;
                continue;
            }
            ExamGradingEngine.AutoGradeResult res = ExamGradingEngine.gradeQuestion(qType, pts, ansKey, stAns);
            BigDecimal earned = res.score() == null ? BigDecimal.ZERO : res.score();
            autoScore = autoScore.add(earned);
            jdbc.update("""
                    UPDATE qb_attempt_answers
                    SET score = ?, is_correct = ?, graded_at = ?
                    WHERE attempt_id = ? AND question_id = ?
                    """, earned, res.isCorrect(), Timestamp.from(submittedAt), attemptId, qId);
        }

        String nextStatus = hasEssay ? "SUBMITTED" : "GRADED";
        BigDecimal finalScore = hasEssay ? null : autoScore;
        BigDecimal manualScore = hasEssay ? null : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        jdbc.update("""
                UPDATE qb_attempts
                SET submitted_at = ?, auto_score = ?, manual_score = ?, final_score = ?, status = ?
                WHERE id = ?
                """, Timestamp.from(submittedAt), autoScore, manualScore, finalScore, nextStatus, attemptId);
    }

    private void recomputeAttemptTotalsAfterManualGrading(long attemptId) {
        Map<String, Object> sums = jdbc.queryForMap("""
                SELECT COALESCE(sum(aa.score) FILTER (WHERE q.type <> 'ESSAY'), 0) AS auto_sum,
                       COALESCE(sum(aa.score) FILTER (WHERE q.type = 'ESSAY'), 0) AS manual_sum,
                       count(*) FILTER (WHERE q.type = 'ESSAY' AND aa.score IS NULL) AS pending_essay
                FROM qb_attempt_answers aa
                JOIN qb_questions q ON q.id = aa.question_id
                WHERE aa.attempt_id = ?
                """, attemptId);
        BigDecimal autoSum = toBd(sums.get("auto_sum")).setScale(2, RoundingMode.HALF_UP);
        BigDecimal manualSum = toBd(sums.get("manual_sum")).setScale(2, RoundingMode.HALF_UP);
        int pending = ((Number) sums.get("pending_essay")).intValue();
        String status = pending == 0 ? "GRADED" : "SUBMITTED";
        BigDecimal finalScore = pending == 0 ? autoSum.add(manualSum).setScale(2, RoundingMode.HALF_UP) : null;

        jdbc.update("""
                UPDATE qb_attempts
                SET auto_score = ?, manual_score = ?, final_score = ?, status = ?
                WHERE id = ?
                """, autoSum, manualSum, finalScore, status, attemptId);
    }

    private AttemptDetailDto buildAttemptDetail(long attemptId, boolean autoSubmitted) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT att.*, ex.title AS exam_title, ex.subject_id, s.name AS subject_name,
                       ex.exam_type, ex.duration_min, ex.total_points,
                       st.student_code, u.full_name AS student_name,
                       COALESCE(asg.shuffle_questions, TRUE) AS shuffle_questions,
                       COALESCE(asg.shuffle_options, TRUE) AS shuffle_options,
                       c.name AS class_name
                FROM qb_attempts att
                JOIN qb_exams ex ON ex.id = att.exam_id
                JOIN subjects s ON s.id = ex.subject_id
                JOIN students st ON st.id = att.student_id
                JOIN users u ON u.id = st.id
                LEFT JOIN qb_exam_assignments asg ON asg.id = att.assignment_id
                LEFT JOIN classes c ON c.id = asg.class_id
                WHERE att.id = ?
                """, attemptId);
        if (rows.isEmpty()) {
            throw notFound("ATTEMPT_NOT_FOUND", "Không tìm thấy lượt làm bài.");
        }
        Map<String, Object> att = rows.getFirst();
        long examId = ((Number) att.get("exam_id")).longValue();
        long seed = ((Number) att.get("shuffle_seed")).longValue();
        String status = String.valueOf(att.get("status"));
        boolean revealAnswers = !"IN_PROGRESS".equals(status);
        boolean shufQ = Boolean.TRUE.equals(att.get("shuffle_questions"));
        boolean shufO = Boolean.TRUE.equals(att.get("shuffle_options"));

        List<Map<String, Object>> qRows = jdbc.queryForList("""
                SELECT eq.ordinal, eq.points, q.*,
                       aa.answer AS student_answer, aa.is_correct, aa.score AS earned_score, aa.teacher_comment
                FROM qb_exam_questions eq
                JOIN qb_questions q ON q.id = eq.question_id
                LEFT JOIN qb_attempt_answers aa ON aa.attempt_id = ? AND aa.question_id = eq.question_id
                WHERE eq.exam_id = ?
                ORDER BY eq.ordinal ASC
                """, attemptId, examId);

        if (shufQ && qRows.size() > 1) {
            qRows = new ArrayList<>(qRows);
            Collections.shuffle(qRows, new Random(seed));
        }

        List<Long> qIds = qRows.stream().map(r -> ((Number) r.get("id")).longValue()).toList();
        Map<Long, List<OptionDto>> optsMap = loadOptionsByQuestionIds(qIds, revealAnswers);

        int pendingManual = 0;
        List<AttemptQuestionDto> attemptQuestions = new ArrayList<>(qRows.size());
        for (int idx = 0; idx < qRows.size(); idx++) {
            Map<String, Object> qr = qRows.get(idx);
            long qId = ((Number) qr.get("id")).longValue();
            String qType = String.valueOf(qr.get("type"));
            if ("ESSAY".equals(qType) && qr.get("earned_score") == null && revealAnswers) {
                pendingManual++;
            }
            List<OptionDto> opts = new ArrayList<>(optsMap.getOrDefault(qId, List.of()));
            if (shufO && "MCQ".equals(qType) && opts.size() > 1) {
                Collections.shuffle(opts, new Random(seed ^ qId));
            }
            List<String> qImgs = parseStringList(String.valueOf(qr.get("question_image_refs")));
            List<String> aImgs = parseStringList(String.valueOf(qr.get("answer_image_refs")));
            List<String> mFiles = parseStringList(String.valueOf(qr.get("media_file_ids")));
            boolean hasQImg = !qImgs.isEmpty() || !mFiles.isEmpty();
            boolean hasAImg = !aImgs.isEmpty();

            attemptQuestions.add(new AttemptQuestionDto(
                    qId,
                    idx + 1,
                    toBd(qr.get("points")),
                    qType,
                    String.valueOf(qr.get("content")),
                    hasQImg,
                    hasQImg ? "/api/v1/exambank/questions/" + qId + "/media/question" : null,
                    opts,
                    qr.get("student_answer") == null ? null : String.valueOf(qr.get("student_answer")),
                    revealAnswers ? (Boolean) qr.get("is_correct") : null,
                    revealAnswers ? (BigDecimal) qr.get("earned_score") : null,
                    revealAnswers && qr.get("teacher_comment") != null ? String.valueOf(qr.get("teacher_comment")) : null,
                    revealAnswers && qr.get("answer_key") != null ? String.valueOf(qr.get("answer_key")) : null,
                    revealAnswers && qr.get("explanation") != null ? String.valueOf(qr.get("explanation")) : null,
                    revealAnswers && hasAImg ? "/api/v1/exambank/questions/" + qId + "/media/answer" : null
            ));
        }

        Instant startedAt = ((Timestamp) att.get("started_at")).toInstant();
        Instant expiresAt = ((Timestamp) att.get("expires_at")).toInstant();
        Timestamp subTs = (Timestamp) att.get("submitted_at");
        long remaining = "IN_PROGRESS".equals(status) ? Math.max(0L, expiresAt.getEpochSecond() - Instant.now().getEpochSecond()) : 0L;

        return new AttemptDetailDto(
                attemptId,
                examId,
                att.get("assignment_id") == null ? null : ((Number) att.get("assignment_id")).longValue(),
                String.valueOf(att.get("exam_title")),
                String.valueOf(att.get("subject_id")),
                String.valueOf(att.get("subject_name")),
                String.valueOf(att.get("exam_type")),
                ((Number) att.get("duration_min")).intValue(),
                toBd(att.get("total_points")),
                ((Number) att.get("student_id")).longValue(),
                String.valueOf(att.get("student_code")),
                String.valueOf(att.get("student_name")),
                att.get("class_name") == null ? null : String.valueOf(att.get("class_name")),
                ((Number) att.get("attempt_no")).intValue(),
                startedAt,
                expiresAt,
                subTs == null ? null : subTs.toInstant(),
                remaining,
                status,
                autoSubmitted,
                (BigDecimal) att.get("auto_score"),
                (BigDecimal) att.get("manual_score"),
                (BigDecimal) att.get("final_score"),
                pendingManual,
                attemptQuestions
        );
    }

    private record ValidatedQuestion(
            String subjectId, int grade, String topic, String type, String difficulty,
            String content, String answerKey, String explanation, String mediaIdsJson,
            List<OptionInput> options
    ) {}

    private QuestionDto insertQuestionInternal(UserPrincipal viewer, UpsertQuestionRequest req, String source) {
        ValidatedQuestion vq = validateQuestionInput(req);
        String deptId = resolveDepartmentForSubject(vq.subjectId(), viewer.getId());
        String initialStatus = isLeadership(viewer) || isHeadOrDeputyOf(viewer, deptId) ? "APPROVED" : "DRAFT";

        Long qId = jdbc.queryForObject("""
                INSERT INTO qb_questions (
                    subject_id, grade, topic, type, content, media_file_ids,
                    answer_key, explanation, difficulty, source, owner_id, department_id, status
                ) VALUES (?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class,
                vq.subjectId(), (short) vq.grade(), vq.topic(), vq.type(), vq.content(), vq.mediaIdsJson(),
                vq.answerKey(), vq.explanation(), vq.difficulty(), source, viewer.getId(), deptId, initialStatus);

        replaceOptions(qId, vq.options());
        return loadQuestionOr404(qId, true);
    }

    private ValidatedQuestion validateQuestionInput(UpsertQuestionRequest req) {
        String subj = req.subjectId().strip().toUpperCase(Locale.ROOT);
        requireSubjectExists(subj);
        int grade = req.grade() == null ? 12 : req.grade();
        String type = req.type().strip().toUpperCase(Locale.ROOT);
        if (!QUESTION_TYPES.contains(type)) {
            throw badRequest("INVALID_QUESTION_TYPE", "Loại câu hỏi phải thuộc MCQ, TRUE_FALSE_4, SHORT_ANSWER hoặc ESSAY.");
        }
        String diff = null;
        if (req.difficulty() != null && !req.difficulty().isBlank()) {
            diff = req.difficulty().strip().toUpperCase(Locale.ROOT);
            if (!DIFFICULTIES.contains(diff)) {
                throw badRequest("INVALID_DIFFICULTY", "Mức độ nhận thức phải thuộc NB, TH, VD hoặc VDC.");
            }
        }
        List<OptionInput> opts = req.options() == null ? List.of() : req.options();
        String ansKey = req.answerKey() == null ? "" : req.answerKey().strip();

        if ("MCQ".equals(type)) {
            if (opts.size() < 2) {
                throw badRequest("INVALID_MCQ_OPTIONS", "Câu hỏi trắc nghiệm MCQ cần ít nhất 2 phương án lựa chọn.");
            }
            if (ansKey.isEmpty()) {
                ansKey = opts.stream().filter(o -> Boolean.TRUE.equals(o.isCorrect()))
                        .map(OptionInput::label).findFirst().orElse("");
            }
            ansKey = ansKey.toUpperCase(Locale.ROOT);
            if (ansKey.isEmpty()) {
                throw badRequest("MISSING_ANSWER_KEY", "Câu hỏi MCQ phải xác định đáp án đúng.");
            }
            String finalAns = ansKey;
            opts = opts.stream().map(o -> {
                String lbl = o.label().strip().toUpperCase(Locale.ROOT);
                return new OptionInput(lbl, o.content().strip(), lbl.equals(finalAns));
            }).toList();
        } else if ("TRUE_FALSE_4".equals(type)) {
            if (opts.size() != 4) {
                throw badRequest("INVALID_TF4_OPTIONS", "Câu hỏi Đúng/Sai 4 ý (TRUE_FALSE_4) phải có đúng 4 mệnh đề a, b, c, d.");
            }
            Map<String, Boolean> tf = ExamGradingEngine.parseTrueFalseMap(ansKey);
            String[] labels = {"a", "b", "c", "d"};
            List<OptionInput> normOpts = new ArrayList<>(4);
            Map<String, Boolean> canonical = new LinkedHashMap<>();
            for (int i = 0; i < 4; i++) {
                OptionInput in = opts.get(i);
                String lbl = labels[i];
                boolean corr = tf.containsKey(lbl) ? tf.get(lbl) : Boolean.TRUE.equals(in.isCorrect());
                canonical.put(lbl, corr);
                normOpts.add(new OptionInput(lbl, in.content().strip(), corr));
            }
            opts = normOpts;
            ansKey = ExamGradingEngine.canonicalizeTrueFalseKey(canonical);
        } else if ("SHORT_ANSWER".equals(type)) {
            if (ansKey.isEmpty()) {
                throw badRequest("MISSING_ANSWER_KEY", "Câu hỏi trả lời ngắn (SHORT_ANSWER) phải có đáp án chuẩn.");
            }
            opts = List.of();
        } else {
            opts = List.of();
        }

        String mediaJson;
        try {
            mediaJson = json.writeValueAsString(req.mediaFileIds() == null ? List.of() : req.mediaFileIds());
        } catch (Exception e) {
            mediaJson = "[]";
        }
        return new ValidatedQuestion(
                subj, grade, trimOrNull(req.topic()), type, diff,
                req.content().strip(), ansKey.isEmpty() ? null : ansKey,
                trimOrNull(req.explanation()), mediaJson, opts
        );
    }

    private void replaceOptions(long questionId, List<OptionInput> options) {
        jdbc.update("DELETE FROM qb_options WHERE question_id = ?", questionId);
        if (options == null || options.isEmpty()) return;
        for (int i = 0; i < options.size(); i++) {
            OptionInput o = options.get(i);
            jdbc.update("""
                    INSERT INTO qb_options (question_id, ordinal, label, content, is_correct)
                    VALUES (?, ?, ?, ?, ?)
                    """, questionId, (short) (i + 1), o.label(), o.content(), Boolean.TRUE.equals(o.isCorrect()));
        }
    }

    private void saveExamQuestionItems(long examId, List<ExamQuestionItemInput> items, BigDecimal totalPoints) {
        if (items == null || items.isEmpty()) return;
        BigDecimal defaultEach = totalPoints.divide(BigDecimal.valueOf(items.size()), 2, RoundingMode.HALF_UP);
        record IndexedItem(int ordinal, long qId, BigDecimal pts) {}
        List<IndexedItem> indexed = new ArrayList<>(items.size());
        for (int i = 0; i < items.size(); i++) {
            ExamQuestionItemInput it = items.get(i);
            BigDecimal pts = it.points() != null && it.points().compareTo(BigDecimal.ZERO) > 0
                    ? it.points().setScale(2, RoundingMode.HALF_UP) : defaultEach;
            indexed.add(new IndexedItem(i + 1, it.questionId(), pts));
        }
        jdbc.batchUpdate("INSERT INTO qb_exam_questions (exam_id, question_id, ordinal, points) VALUES (?, ?, ?, ?)",
                indexed, indexed.size(), (ps, row) -> {
                    ps.setLong(1, examId);
                    ps.setLong(2, row.qId());
                    ps.setShort(3, (short) row.ordinal());
                    ps.setBigDecimal(4, row.pts());
                });
    }

    private static BigDecimal resolveExamTotalPoints(List<ExamQuestionItemInput> items, BigDecimal requestedTotal) {
        if (items != null && !items.isEmpty() && items.stream().allMatch(i -> i.points() != null && i.points().compareTo(BigDecimal.ZERO) > 0)) {
            return items.stream().map(ExamQuestionItemInput::points)
                    .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        }
        return (requestedTotal != null && requestedTotal.compareTo(BigDecimal.ZERO) > 0
                ? requestedTotal : BigDecimal.TEN).setScale(2, RoundingMode.HALF_UP);
    }

    private QuestionDto loadQuestionOr404(long id, boolean includeAnswers) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT q.*, s.name AS subject_name, u.full_name AS owner_name
                FROM qb_questions q
                JOIN subjects s ON s.id = q.subject_id
                LEFT JOIN users u ON u.id = q.owner_id
                WHERE q.id = ? AND q.deleted_at IS NULL
                """, id);
        if (rows.isEmpty()) {
            throw notFound("QUESTION_NOT_FOUND", "Không tìm thấy câu hỏi.");
        }
        return mapQuestionsBatch(rows, includeAnswers).getFirst();
    }

    private List<QuestionDto> mapQuestionsBatch(List<Map<String, Object>> rows, boolean includeAnswers) {
        if (rows.isEmpty()) return List.of();
        List<Long> ids = rows.stream().map(r -> ((Number) r.get("id")).longValue()).toList();
        Map<Long, List<OptionDto>> optionsByQ = loadOptionsByQuestionIds(ids, includeAnswers);

        List<QuestionDto> out = new ArrayList<>(rows.size());
        for (Map<String, Object> r : rows) {
            long id = ((Number) r.get("id")).longValue();
            String src = String.valueOf(r.get("source"));
            List<String> qImgs = parseStringList(String.valueOf(r.get("question_image_refs")));
            List<String> aImgs = parseStringList(String.valueOf(r.get("answer_image_refs")));
            List<UUID> mediaIds = parseUuidList(String.valueOf(r.get("media_file_ids")));
            boolean hasQImg = !qImgs.isEmpty() || !mediaIds.isEmpty();
            boolean hasAImg = !aImgs.isEmpty();

            out.add(new QuestionDto(
                    id,
                    ((Number) r.get("version")).longValue(),
                    String.valueOf(r.get("subject_id")),
                    String.valueOf(r.get("subject_name")),
                    ((Number) r.get("grade")).intValue(),
                    r.get("topic") == null ? null : String.valueOf(r.get("topic")),
                    String.valueOf(r.get("type")),
                    String.valueOf(r.get("content")),
                    optionsByQ.getOrDefault(id, List.of()),
                    includeAnswers && r.get("answer_key") != null ? String.valueOf(r.get("answer_key")) : null,
                    includeAnswers && r.get("explanation") != null ? String.valueOf(r.get("explanation")) : null,
                    r.get("difficulty") == null ? null : String.valueOf(r.get("difficulty")),
                    src,
                    r.get("source_ref") == null ? null : String.valueOf(r.get("source_ref")),
                    "VNHSGE".equals(src) ? VnhsgeCatalogImporter.VNHSGE_CITATION : null,
                    hasQImg,
                    hasQImg ? "/api/v1/exambank/questions/" + id + "/media/question" : null,
                    hasAImg,
                    includeAnswers && hasAImg ? "/api/v1/exambank/questions/" + id + "/media/answer" : null,
                    mediaIds,
                    r.get("owner_id") == null ? null : ((Number) r.get("owner_id")).longValue(),
                    r.get("owner_name") != null ? String.valueOf(r.get("owner_name"))
                            : ("VNHSGE".equals(src) ? "Nguồn học thuật VNHSGE" : null),
                    r.get("department_id") == null ? null : String.valueOf(r.get("department_id")),
                    String.valueOf(r.get("status")),
                    r.get("review_notes") == null ? null : String.valueOf(r.get("review_notes")),
                    ((Timestamp) r.get("created_at")).toInstant(),
                    ((Timestamp) r.get("updated_at")).toInstant()
            ));
        }
        return out;
    }

    private Map<Long, List<OptionDto>> loadOptionsByQuestionIds(List<Long> qIds, boolean includeCorrectFlag) {
        if (qIds.isEmpty()) return Map.of();
        Long[] arr = qIds.toArray(new Long[0]);
        Map<Long, List<OptionDto>> map = new LinkedHashMap<>();
        jdbc.query("""
                SELECT id, question_id, label, content, is_correct
                FROM qb_options
                WHERE question_id = ANY(?)
                ORDER BY question_id ASC, ordinal ASC, id ASC
                """, rs -> {
            long qId = rs.getLong("question_id");
            map.computeIfAbsent(qId, k -> new ArrayList<>()).add(new OptionDto(
                    rs.getLong("id"),
                    rs.getString("label"),
                    rs.getString("content"),
                    includeCorrectFlag ? rs.getBoolean("is_correct") : null
            ));
        }, (Object) arr);
        return map;
    }

    private static final String EXAM_SUMMARY_SELECT = """
            SELECT e.*, s.name AS subject_name, u.full_name AS owner_name,
                   (SELECT count(*) FROM qb_exam_questions eq WHERE eq.exam_id = e.id) AS q_cnt,
                   (SELECT count(*) FROM qb_exam_assignments asg WHERE asg.exam_id = e.id) AS cls_cnt,
                   (SELECT count(*) FROM qb_attempts att WHERE att.exam_id = e.id AND att.status IN ('SUBMITTED','GRADED')) AS att_cnt
            FROM qb_exams e
            JOIN subjects s ON s.id = e.subject_id
            JOIN users u ON u.id = e.owner_id
            """;

    private ExamSummaryDto loadExamSummaryOr404(long examId) {
        List<ExamSummaryDto> list = jdbc.query(EXAM_SUMMARY_SELECT + " WHERE e.id = ? AND e.deleted_at IS NULL",
                this::mapExamSummary, examId);
        if (list.isEmpty()) {
            throw notFound("EXAM_NOT_FOUND", "Không tìm thấy đề ôn tập.");
        }
        return list.getFirst();
    }

    private ExamSummaryDto mapExamSummary(java.sql.ResultSet rs, int rowNum) throws java.sql.SQLException {
        return new ExamSummaryDto(
                rs.getLong("id"),
                rs.getLong("version"),
                rs.getString("title"),
                rs.getString("description"),
                rs.getString("subject_id"),
                rs.getString("subject_name"),
                rs.getInt("grade"),
                rs.getObject("term_id") == null ? null : rs.getLong("term_id"),
                rs.getString("exam_type"),
                rs.getInt("duration_min"),
                rs.getBigDecimal("total_points"),
                rs.getInt("q_cnt"),
                rs.getString("visibility"),
                rs.getString("status"),
                rs.getObject("file_id", UUID.class),
                rs.getObject("generator_seed") == null ? null : rs.getLong("generator_seed"),
                rs.getLong("owner_id"),
                rs.getString("owner_name"),
                rs.getString("department_id"),
                rs.getString("review_notes"),
                rs.getInt("cls_cnt"),
                rs.getInt("att_cnt"),
                rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant()
        );
    }

    private List<ExamAssignmentDto> listAssignmentsInternal(long examId) {
        return jdbc.query("""
                SELECT a.*, c.name AS class_name, c.grade_level,
                       (SELECT count(*) FROM qb_attempts att WHERE att.assignment_id = a.id AND att.status IN ('SUBMITTED','GRADED')) AS sub_cnt
                FROM qb_exam_assignments a
                JOIN classes c ON c.id = a.class_id
                WHERE a.exam_id = ?
                ORDER BY c.grade_level DESC, c.name ASC
                """, (rs, i) -> new ExamAssignmentDto(
                rs.getLong("id"),
                rs.getLong("exam_id"),
                rs.getLong("class_id"),
                rs.getString("class_name"),
                rs.getInt("grade_level"),
                rs.getTimestamp("open_at").toInstant(),
                rs.getTimestamp("close_at").toInstant(),
                rs.getInt("max_attempts"),
                rs.getBoolean("shuffle_questions"),
                rs.getBoolean("shuffle_options"),
                rs.getInt("sub_cnt"),
                rs.getTimestamp("created_at").toInstant()
        ), examId);
    }

    private AttemptSummaryRowDto mapAttemptSummaryRow(java.sql.ResultSet rs, int rowNum) throws java.sql.SQLException {
        Timestamp sub = rs.getTimestamp("submitted_at");
        return new AttemptSummaryRowDto(
                rs.getLong("attempt_id"),
                rs.getLong("exam_id"),
                rs.getLong("student_id"),
                rs.getString("student_code"),
                rs.getString("student_name"),
                rs.getObject("class_id") == null ? null : rs.getLong("class_id"),
                rs.getString("class_name"),
                rs.getInt("attempt_no"),
                rs.getTimestamp("started_at").toInstant(),
                sub == null ? null : sub.toInstant(),
                rs.getString("status"),
                rs.getBigDecimal("auto_score"),
                rs.getBigDecimal("manual_score"),
                rs.getBigDecimal("final_score"),
                rs.getInt("pending_cnt")
        );
    }

    private Map<String, Object> loadAttemptRowOr404(long attemptId) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM qb_attempts WHERE id = ?", attemptId);
        if (rows.isEmpty()) {
            throw notFound("ATTEMPT_NOT_FOUND", "Không tìm thấy lượt làm bài.");
        }
        return rows.getFirst();
    }

    private Map<String, Object> loadAttemptRowForUpdateOr404(long attemptId) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM qb_attempts WHERE id = ? FOR UPDATE", attemptId);
        if (rows.isEmpty()) {
            throw notFound("ATTEMPT_NOT_FOUND", "Không tìm thấy lượt làm bài.");
        }
        return rows.getFirst();
    }

    // --- Access & Permission Checks ---

    private void recordAudit(UserPrincipal viewer, String action, String resourceType, String resourceId, String payload) {
        audit.record(String.valueOf(viewer.getId()), "STAFF", action, resourceType, resourceId, null, null, payload, "SUCCESS");
    }

    private static boolean hasRole(UserPrincipal viewer, String role) {
        if (viewer == null) return false;
        if (viewer.getGrants() != null && viewer.getGrants().stream().anyMatch(g -> role.equalsIgnoreCase(g.getRoleId()))) {
            return true;
        }
        String authName = "ROLE_" + role.toUpperCase(Locale.ROOT);
        return viewer.getAuthorities() != null && viewer.getAuthorities().stream()
                .anyMatch(a -> authName.equalsIgnoreCase(a.getAuthority()));
    }

    private void requireStaffAcademic(UserPrincipal viewer) {
        if (viewer == null) {
            throw new AppException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Yêu cầu xác thực tài khoản.");
        }
        boolean ok = STAFF_ACADEMIC_ROLES.stream().anyMatch(r -> hasRole(viewer, r));
        if (!ok) {
            throw forbidden("Chức năng Ngân hàng đề chuyên môn chỉ dành cho Giáo viên, Tổ trưởng, Giáo vụ và Ban Giám hiệu.");
        }
    }

    private Long requireStudentSelf(UserPrincipal viewer) {
        if (viewer == null || !hasRole(viewer, "student")) {
            throw forbidden("Chức năng làm bài trực tuyến chỉ dành cho tài khoản Học sinh.");
        }
        Long studentId = findStudentIdByUserId(viewer.getId());
        if (studentId == null) {
            throw notFound("STUDENT_NOT_FOUND", "Không tìm thấy hồ sơ học sinh gắn với tài khoản.");
        }
        return studentId;
    }

    private Long findStudentIdByUserId(long userId) {
        List<Long> ids = jdbc.queryForList("SELECT id FROM students WHERE id = ?", Long.class, userId);
        return ids.isEmpty() ? null : ids.getFirst();
    }

    private void verifyAttemptReadAccess(UserPrincipal viewer, long attemptStudentId) {
        if (viewer == null) {
            throw new AppException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Yêu cầu xác thực tài khoản.");
        }
        if (hasRole(viewer, "student")) {
            if (viewer.getId() != attemptStudentId) {
                throw forbidden("Bạn không được xem bài làm của học sinh khác.");
            }
            return;
        }
        requireStaffAcademic(viewer);
    }

    private void verifyStudentProgressReadAccess(UserPrincipal viewer, long studentId) {
        if (viewer == null) {
            throw new AppException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Yêu cầu xác thực tài khoản.");
        }
        if (hasRole(viewer, "student")) {
            if (viewer.getId() != studentId) {
                throw forbidden("Học sinh chỉ được xem tiến độ ôn tập của chính mình.");
            }
            return;
        }
        if (hasRole(viewer, "guardian") || hasRole(viewer, "parent")) {
            Integer linked = jdbc.queryForObject("""
                    SELECT count(*) FROM guardian_student_links gsl
                    JOIN guardians g ON g.id = gsl.guardian_id
                    WHERE g.user_id = ? AND gsl.student_id = ? AND gsl.status = 'VERIFIED'
                    """, Integer.class, viewer.getId(), studentId);
            if (linked == null || linked == 0) {
                throw forbidden("Phụ huynh chỉ được xem tiến độ ôn tập của con đã xác minh liên kết.");
            }
            return;
        }
        requireStaffAcademic(viewer);
    }

    private void requireQuestionWrite(UserPrincipal viewer, QuestionDto q) {
        if (isLeadership(viewer)) return;
        if (Objects.equals(q.ownerId(), viewer.getId())) return;
        if (q.departmentId() != null && isHeadOrDeputyOf(viewer, q.departmentId())) return;
        throw forbidden("Bạn chỉ được chỉnh sửa hoặc xóa câu hỏi do chính mình tạo (hoặc thuộc quyền Tổ trưởng tổ mình).");
    }

    private void requireExamWrite(UserPrincipal viewer, ExamSummaryDto e) {
        if (isLeadership(viewer)) return;
        if (Objects.equals(e.ownerId(), viewer.getId())) return;
        if (e.departmentId() != null && isHeadOrDeputyOf(viewer, e.departmentId())) return;
        throw forbidden("Bạn chỉ được chỉnh sửa hoặc xóa đề ôn tập do chính mình tạo.");
    }

    private void requireDeptReviewPermission(UserPrincipal viewer, String deptId) {
        if (isLeadership(viewer)) return;
        if (deptId != null && isHeadOrDeputyOf(viewer, deptId)) return;
        throw forbidden("Chỉ Tổ trưởng / Tổ phó của đúng tổ chuyên môn (" + deptId + ") hoặc Ban Giám hiệu mới có quyền duyệt.");
    }

    private boolean isLeadership(UserPrincipal viewer) {
        return LEADERSHIP_ROLES.stream().anyMatch(r -> hasRole(viewer, r));
    }

    private boolean isLeadershipOrGiaoVu(UserPrincipal viewer) {
        return isLeadership(viewer) || hasRole(viewer, "giao_vu");
    }

    private boolean isHeadOrDeputyOf(UserPrincipal viewer, String deptId) {
        if (deptId == null) return false;
        Integer cnt = jdbc.queryForObject("""
                SELECT count(*) FROM department_members
                WHERE department_id = ? AND user_id = ? AND role_in_dept IN ('HEAD', 'DEPUTY')
                """, Integer.class, deptId, viewer.getId());
        if (cnt != null && cnt > 0) return true;
        return viewer.getGrants() != null && viewer.getGrants().stream().anyMatch(g ->
                ("to_truong".equalsIgnoreCase(g.getRoleId()) || "to_pho".equalsIgnoreCase(g.getRoleId()))
                        && "DEPARTMENT".equalsIgnoreCase(g.getScopeType())
                        && deptId.equalsIgnoreCase(g.getScopeId()));
    }

    private String findUserDeptId(long userId) {
        List<String> depts = jdbc.queryForList("""
                SELECT department_id FROM department_members WHERE user_id = ? ORDER BY department_id LIMIT 1
                """, String.class, userId);
        return depts.isEmpty() ? null : depts.getFirst();
    }

    private String resolveDepartmentForSubject(String subjectId, Long fallbackUserId) {
        List<String> sDepts = jdbc.queryForList("SELECT department_id FROM subjects WHERE id = ?", String.class, subjectId);
        if (!sDepts.isEmpty() && sDepts.getFirst() != null && !sDepts.getFirst().isBlank()) {
            return sDepts.getFirst();
        }
        return fallbackUserId == null ? null : findUserDeptId(fallbackUserId);
    }

    private boolean teachesClass(long userId, long classId) {
        Integer cnt = jdbc.queryForObject("""
                SELECT count(*) FROM (
                    SELECT 1 FROM teaching_assignments WHERE teacher_id = ? AND class_id = ?
                    UNION ALL
                    SELECT 1 FROM classes WHERE homeroom_teacher_id = ? AND id = ?
                ) x
                """, Integer.class, userId, classId, userId, classId);
        return cnt != null && cnt > 0;
    }

    private void requireSubjectExists(String subjectId) {
        if (subjectId == null || subjectId.isBlank() || "CHUYEN_DE".equals(subjectId)) {
            throw badRequest("INVALID_SUBJECT", "Mã môn học không hợp lệ.");
        }
        Integer cnt = jdbc.queryForObject("SELECT count(*) FROM subjects WHERE id = ?", Integer.class, subjectId);
        if (cnt == null || cnt == 0) {
            throw notFound("SUBJECT_NOT_FOUND", "Không tìm thấy môn học: " + subjectId);
        }
    }

    private List<String> parseStringList(String raw) {
        if (raw == null || raw.isBlank() || "null".equals(raw)) return List.of();
        try {
            return json.readValue(raw, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    private List<UUID> parseUuidList(String raw) {
        List<String> strs = parseStringList(raw);
        List<UUID> out = new ArrayList<>();
        for (String s : strs) {
            try {
                out.add(UUID.fromString(s));
            } catch (Exception ignored) {
            }
        }
        return out;
    }

    private static String detectImageType(byte[] data) {
        if (data.length >= 4 && (data[0] & 0xFF) == 0x89 && data[1] == 'P' && data[2] == 'N' && data[3] == 'G') {
            return "image/png";
        }
        if (data.length >= 2 && (data[0] & 0xFF) == 0xFF && (data[1] & 0xFF) == 0xD8) {
            return "image/jpeg";
        }
        if (data.length >= 4 && data[0] == 'G' && data[1] == 'I' && data[2] == 'F') {
            return "image/gif";
        }
        return "application/octet-stream";
    }

    private static BigDecimal toBd(Object o) {
        if (o == null) return BigDecimal.ZERO;
        if (o instanceof BigDecimal bd) return bd;
        return new BigDecimal(String.valueOf(o));
    }

    private static String trimOrNull(String s) {
        if (s == null) return null;
        String t = s.strip();
        return t.isEmpty() ? null : t;
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }

    private static double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static AppException badRequest(String code, String msg) {
        return new AppException(HttpStatus.BAD_REQUEST, code, msg);
    }

    private static AppException forbidden(String msg) {
        return new AppException(HttpStatus.FORBIDDEN, "FORBIDDEN", msg);
    }

    private static AppException notFound(String code, String msg) {
        return new AppException(HttpStatus.NOT_FOUND, code, msg);
    }

    private static AppException conflict(String code, String msg) {
        return new AppException(HttpStatus.CONFLICT, code, msg);
    }
}
