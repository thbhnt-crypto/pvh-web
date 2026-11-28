package vn.edu.thptphanvanhon.backend.modules.grading.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.*;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.Tt22GradingDtos.*;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Assessment;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Gradebook;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.GradebookId;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Score;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.AssessmentRepository;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.GradebookRepository;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.ScoreRepository;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class Tt22GradingService implements GradeChangeCallbacks {
    private static final LocalDate MIN_RULE_DATE = LocalDate.of(2021, 9, 5);

    private final GradebookRepository gradebooks;
    private final AssessmentRepository assessments;
    private final ScoreRepository scores;
    private final ClassEntityRepository classes;
    private final TermRepository terms;
    private final AcademicYearRepository years;
    private final SubjectRepository subjects;
    private final StudentRepository students;
    private final EnrollmentRepository enrollments;
    private final TeachingAssignmentRepository assignments;
    private final AcademicAccess access;
    private final GradingRules gradingRules;
    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final AuditService audit;
    private final OutboxService outbox;

    private record StudentRow(Long id, String studentCode, String fullName) {}

    private record SubjectMeta(
            String id,
            String name,
            Mode mode,
            int periodsPerYear,
            int baseTxCount,
            boolean hasStudyTopic,
            boolean compulsory) {
        int txCount() {
            return baseTxCount + (hasStudyTopic ? 1 : 0);
        }

        int txCountForTerm(int termNumber, List<Integer> chuyenDeTxTerms) {
            return baseTxCount + (hasStudyTopic && chuyenDeTxTerms.contains(termNumber) ? 1 : 0);
        }
    }

    private record StoredSubjectResult(BigDecimal average, String commentValue, boolean complete, Instant lockedAt) {
        Result toCalcResult() {
            return new Result(average, commentValue == null ? null : Comment.valueOf(commentValue), complete);
        }
    }

    private record StoredTermSummary(
            String learningResult, String conductResult, Integer excusedAbsences, Integer unexcusedAbsences,
            String homeroomComment, String title, Instant lockedAt, long version) {}

    private record StoredAnnualSummary(
            String learningResult, String conductResult, Integer excusedAbsences, Integer unexcusedAbsences,
            String homeroomComment, String title, String promotionStatus, Instant lockedAt) {}

    private record SignoffRow(int revision, Long signedBy, String signedByName, Instant signedAt, boolean hadPriorSignature) {
        SignoffDto toDto() {
            if (signedBy != null) {
                return new SignoffDto(revision, "SIGNED", signedBy, signedByName, signedAt);
            }
            return new SignoffDto(revision, hadPriorSignature ? "NEEDS_RESIGN" : "UNSIGNED", null, null, null);
        }
    }

    private boolean isGiaoVu(UserPrincipal p) {
        return access.global(p, "giao_vu");
    }

    private boolean canSignTranscript(UserPrincipal p) {
        if (p.getGrants() == null) {
            return false;
        }
        return p.getGrants().stream().anyMatch(g ->
                "GLOBAL".equals(g.getScopeType()) && "*".equals(g.getScopeId())
                        && ("hieu_truong".equals(g.getRoleId()) || "principal".equals(g.getRoleId())));
    }

    private GradingRules.RuleSet rulesFor(LocalDate date) {
        LocalDate effective = (date == null || date.isBefore(MIN_RULE_DATE)) ? MIN_RULE_DATE : date;
        return gradingRules.activeOn(effective);
    }

    private static Mode modeOf(Subject s) {
        return "COMMENT".equals(s.getEvaluationMode()) ? Mode.COMMENT : Mode.SCORE;
    }

    private static int periodsPerYearOf(Subject s) {
        return s.getPeriodsPerYear() != null && s.getPeriodsPerYear() > 0
                ? s.getPeriodsPerYear() : Math.max(35, s.getWeeklyPeriods() * 35);
    }

    private Set<String> loadStudyTopicSubjectsForClass(Long classId) {
        List<String> configured = jdbc.queryForList("""
                SELECT st.subject_id
                FROM classes c
                JOIN subject_combination_study_topics st ON st.combination_id = c.combination_id
                JOIN subjects s ON s.id = st.subject_id
                WHERE c.id = ? AND c.combination_id IS NOT NULL AND s.evaluation_mode = 'SCORE'
                ORDER BY st.ordinal ASC, st.subject_id ASC
                LIMIT 3
                """, String.class, classId);
        if (!configured.isEmpty()) {
            return new LinkedHashSet<>(configured);
        }
        List<String> fallback = jdbc.queryForList("""
                SELECT sci.subject_id
                FROM classes c
                JOIN subject_combination_items sci ON sci.combination_id = c.combination_id
                JOIN subjects s ON s.id = sci.subject_id
                WHERE c.id = ? AND c.combination_id IS NOT NULL AND s.evaluation_mode = 'SCORE'
                ORDER BY sci.subject_id ASC
                LIMIT 3
                """, String.class, classId);
        return new LinkedHashSet<>(fallback);
    }

    private SubjectMeta toMeta(Subject s, ClassEntity schoolClass, Term term) {
        Mode mode = modeOf(s);
        int ppy = periodsPerYearOf(s);
        int baseTx = Tt22Calculator.regularCount(mode, ppy);
        boolean studyTopic = false;
        if (mode == Mode.SCORE && schoolClass != null) {
            Set<String> cdSubjects = loadStudyTopicSubjectsForClass(schoolClass.getId());
            if (cdSubjects.contains(s.getId())) {
                if (term == null) {
                    studyTopic = true;
                } else {
                    List<Integer> cdTerms = rulesFor(schoolClass.getAcademicYear().getEndDate()).chuyenDeTxTerms();
                    studyTopic = cdTerms.contains(term.getTermNumber());
                }
            }
        }
        return new SubjectMeta(s.getId(), s.getName(), mode, ppy, baseTx, studyTopic, s.isCompulsory());
    }

    private GradebookPermissionsDto permissionsFor(UserPrincipal p, Long classId, String subjectId, Long termId, String status) {
        boolean assigned = access.teaches(p, classId, subjectId, termId);
        boolean giaoVu = isGiaoVu(p);
        return new GradebookPermissionsDto(
                "UNINITIALIZED".equals(status) && (assigned || giaoVu),
                "OPEN".equals(status) && assigned,
                "OPEN".equals(status) && giaoVu,
                ("LOCKED".equals(status) || "PUBLISHED".equals(status)) && giaoVu,
                "LOCKED".equals(status) && giaoVu
        );
    }

    private void assertCanReadGradebook(UserPrincipal p, Long classId, String subjectId, Long termId) {
        if (access.schoolReader(p) || access.homeroom(p, classId) || access.teaches(p, classId, subjectId, termId)) {
            return;
        }
        AcademicAccess.denied();
    }

    private ClassEntity validateGradebookContext(Long classId, String subjectId, Long termId, Subject[] outSubject, Term[] outTerm) {
        if ("CHUYEN_DE".equalsIgnoreCase(subjectId)) {
            throw invalid("Chuyên đề học tập không có sổ điểm riêng; điểm cụm chuyên đề được tính là 01 cột ĐĐGtx (CĐ) của môn học tương ứng theo Điều 6 khoản 3 Thông tư 22/2021/TT-BGDĐT");
        }
        var c = required(classes.findById(classId));
        var t = required(terms.findById(termId));
        var s = required(subjects.findById(subjectId));
        if (!c.getAcademicYear().getId().equals(t.getAcademicYear().getId())) {
            throw invalid("Lớp và học kỳ không cùng năm học");
        }
        outSubject[0] = s;
        outTerm[0] = t;
        return c;
    }

    private List<StudentRow> loadClassRoster(Long classId) {
        return jdbc.query("""
                SELECT s.id, s.student_code, u.full_name
                FROM enrollments e
                JOIN students s ON s.id = e.student_id
                JOIN users u ON u.id = s.id
                WHERE e.class_id = ? AND e.status IN ('STUDYING', 'GRADUATED')
                ORDER BY s.first_name NULLS LAST, s.last_name NULLS LAST, s.student_code
                """, (rs, i) -> new StudentRow(rs.getLong(1), rs.getString(2), rs.getString(3)), classId);
    }

    private List<ColumnDto> buildColumns(SubjectMeta meta, List<Assessment> existing) {
        Map<String, Assessment> byKindOrdinal = new HashMap<>();
        for (Assessment a : existing) {
            byKindOrdinal.put(a.getAssessmentType() + ":" + a.getOrdinal(), a);
        }
        List<ColumnDto> cols = new ArrayList<>(meta.txCount() + 2);
        for (int i = 1; i <= meta.baseTxCount(); i++) {
            Assessment a = byKindOrdinal.get("TX:" + i);
            cols.add(new ColumnDto(a == null ? null : a.getId(), "TX" + i, "TX", i,
                    a == null ? "TX" + i : a.getTitle(), a == null ? null : a.getScheduledDate(), 1, false));
        }
        if (meta.hasStudyTopic()) {
            int cdOrd = meta.baseTxCount() + 1;
            Assessment cd = byKindOrdinal.get("TX:" + cdOrd);
            cols.add(new ColumnDto(cd == null ? null : cd.getId(), "CD", "TX", cdOrd,
                    cd == null ? "CĐ" : cd.getTitle(), cd == null ? null : cd.getScheduledDate(), 1, true));
        }
        Assessment gk = byKindOrdinal.get("MIDTERM:1");
        cols.add(new ColumnDto(gk == null ? null : gk.getId(), "GK", "MIDTERM", 1,
                gk == null ? "Giữa kỳ" : gk.getTitle(), gk == null ? null : gk.getScheduledDate(), 2, false));
        Assessment ck = byKindOrdinal.get("FINAL:1");
        cols.add(new ColumnDto(ck == null ? null : ck.getId(), "CK", "FINAL", 1,
                ck == null ? "Cuối kỳ" : ck.getTitle(), ck == null ? null : ck.getScheduledDate(), 2, false));
        return cols;
    }

    private static Attempt toAttempt(Score s) {
        if (s == null) {
            return null;
        }
        Comment c = s.getCommentValue() == null ? null : Comment.valueOf(s.getCommentValue());
        Absence ab = s.getAbsenceType() == null ? Absence.NONE : Absence.valueOf(s.getAbsenceType());
        return new Attempt(s.getValue(), c, ab);
    }

    private Result calculateStudentSemester(SubjectMeta meta, List<ColumnDto> cols, Map<String, Score> studentCellMap) {
        List<Attempt> txAttempts = new ArrayList<>(meta.txCount());
        for (int i = 0; i < meta.txCount(); i++) {
            Long aId = cols.get(i).assessmentId();
            Score sc = aId == null ? null : studentCellMap.get(aId + ":1");
            txAttempts.add(toAttempt(sc));
        }
        Long gkId = cols.get(meta.txCount()).assessmentId();
        Periodic gk = new Periodic(
                gkId == null ? null : toAttempt(studentCellMap.get(gkId + ":1")),
                gkId == null ? null : toAttempt(studentCellMap.get(gkId + ":2")));
        Long ckId = cols.get(meta.txCount() + 1).assessmentId();
        Periodic ck = new Periodic(
                ckId == null ? null : toAttempt(studentCellMap.get(ckId + ":1")),
                ckId == null ? null : toAttempt(studentCellMap.get(ckId + ":2")));
        return Tt22Calculator.semester(meta.mode(), meta.txCount(), txAttempts, gk, ck);
    }

    private static BigDecimal effectiveNumericCell(Score first, Score makeup) {
        if (first == null) {
            return null;
        }
        if ("EXCUSED".equals(first.getAbsenceType())) {
            if (makeup == null || "EXCUSED".equals(makeup.getAbsenceType())) {
                return null;
            }
            if ("UNEXCUSED".equals(makeup.getAbsenceType())) {
                return BigDecimal.ZERO.setScale(1, RoundingMode.UNNECESSARY);
            }
            return makeup.getValue();
        }
        if ("UNEXCUSED".equals(first.getAbsenceType())) {
            return BigDecimal.ZERO.setScale(1, RoundingMode.UNNECESSARY);
        }
        return first.getValue();
    }

    private record GradebookRow(String status, long version, Instant lockedAt, Instant publishedAt) {}

    private GradebookRow loadGradebookRow(Long classId, Long termId, String subjectId, boolean forUpdate) {
        String sql = "SELECT status, version, locked_at, published_at FROM gradebooks WHERE class_id = ? AND term_id = ? AND subject_id = ?"
                + (forUpdate ? " FOR UPDATE" : "");
        return jdbc.query(sql, rs -> rs.next() ? new GradebookRow(
                rs.getString(1),
                rs.getLong(2),
                rs.getTimestamp(3) == null ? null : rs.getTimestamp(3).toInstant(),
                rs.getTimestamp(4) == null ? null : rs.getTimestamp(4).toInstant()) : null,
                classId, termId, subjectId);
    }

    public Tt22GradebookDto getGradebook(Long classId, String subjectId, Long termId, UserPrincipal p) {
        assertCanReadGradebook(p, classId, subjectId, termId);
        Subject[] subjHolder = new Subject[1];
        Term[] termHolder = new Term[1];
        var schoolClass = validateGradebookContext(classId, subjectId, termId, subjHolder, termHolder);
        SubjectMeta meta = toMeta(subjHolder[0], schoolClass, termHolder[0]);

        GradebookRow gbRow = loadGradebookRow(classId, termId, subjectId, false);
        String status = gbRow == null ? "UNINITIALIZED" : gbRow.status();
        long ver = gbRow == null ? 0L : gbRow.version();
        Instant lockedAt = gbRow == null ? null : gbRow.lockedAt();
        Instant publishedAt = gbRow == null ? null : gbRow.publishedAt();

        var existingAssessments = assessments.findBySchoolClassIdAndTermIdAndSubjectIdOrderByAssessmentTypeAscOrdinalAscIdAsc(
                classId, termId, subjectId);
        List<ColumnDto> columns = buildColumns(meta, existingAssessments);

        List<Long> assessmentIds = columns.stream().map(ColumnDto::assessmentId).filter(Objects::nonNull).toList();
        Map<Long, List<Score>> scoresByStudent = new HashMap<>();
        if (!assessmentIds.isEmpty()) {
            scores.findByAssessmentIdInOrderByAssessmentIdAscAttemptAsc(assessmentIds)
                    .forEach(sc -> scoresByStudent.computeIfAbsent(sc.getStudent().getId(), k -> new ArrayList<>()).add(sc));
        }

        Map<Long, StoredSubjectResult> storedResults = loadSubjectTermResults(termId, subjectId);
        List<StudentRow> roster = loadClassRoster(classId);

        Map<Long, Integer> columnOrder = new HashMap<>();
        for (int i = 0; i < columns.size(); i++) {
            if (columns.get(i).assessmentId() != null) {
                columnOrder.put(columns.get(i).assessmentId(), i);
            }
        }

        List<GradebookStudentDto> studentDtos = new ArrayList<>(roster.size());
        for (StudentRow st : roster) {
            List<Score> rawScores = scoresByStudent.getOrDefault(st.id(), List.of());
            Map<String, Score> cellMap = new HashMap<>();
            List<StudentCellDto> cellDtos = rawScores.stream()
                    .filter(sc -> columnOrder.containsKey(sc.getAssessment().getId()))
                    .sorted(Comparator.<Score>comparingInt(sc -> columnOrder.get(sc.getAssessment().getId()))
                            .thenComparingInt(Score::getAttempt))
                    .map(sc -> {
                        cellMap.put(sc.getAssessment().getId() + ":" + sc.getAttempt(), sc);
                        return new StudentCellDto(sc.getId(), sc.getAssessment().getId(), sc.getAttempt(),
                                sc.getValue(), sc.getAbsenceType(), sc.getAbsenceReason(), sc.getCommentValue(), sc.getVersion());
                    })
                    .toList();

            StoredSubjectResult stored = storedResults.get(st.id());
            SubjectResultValueDto resDto;
            if (stored != null) {
                resDto = new SubjectResultValueDto(stored.average(), stored.commentValue(), stored.complete());
            } else {
                Result calc = calculateStudentSemester(meta, columns, cellMap);
                resDto = new SubjectResultValueDto(calc.average(),
                        calc.comment() == null ? null : calc.comment().name(), calc.complete());
            }
            studentDtos.add(new GradebookStudentDto(st.id(), st.studentCode(), st.fullName(), cellDtos, resDto));
        }

        return new Tt22GradebookDto(
                classId, schoolClass.getName(), termId, subjectId, subjHolder[0].getName(),
                meta.mode().name(), meta.periodsPerYear(), meta.txCount(),
                status, ver, lockedAt, publishedAt,
                columns, studentDtos, permissionsFor(p, classId, subjectId, termId, status));
    }

    @Transactional
    public Tt22GradebookDto initializeGradebook(Long classId, String subjectId, InitializeGradebookInput input, UserPrincipal p) {
        Long termId = input.termId();
        if (!access.teaches(p, classId, subjectId, termId) && !isGiaoVu(p)) {
            AcademicAccess.denied();
        }
        Subject[] subjHolder = new Subject[1];
        Term[] termHolder = new Term[1];
        var schoolClass = validateGradebookContext(classId, subjectId, termId, subjHolder, termHolder);
        Subject subject = subjHolder[0];
        Term term = termHolder[0];
        SubjectMeta meta = toMeta(subject, schoolClass, term);

        jdbc.update("""
                INSERT INTO gradebooks (class_id, term_id, subject_id, status, version)
                VALUES (?, ?, ?, 'OPEN', 0)
                ON CONFLICT (class_id, term_id, subject_id) DO NOTHING
                """, classId, termId, subjectId);

        var existing = assessments.findBySchoolClassIdAndTermIdAndSubjectIdOrderByAssessmentTypeAscOrdinalAscIdAsc(
                classId, termId, subjectId);
        Set<String> presentSlots = existing.stream()
                .map(a -> a.getAssessmentType() + ":" + a.getOrdinal())
                .collect(Collectors.toSet());

        boolean createdAny = false;
        for (int i = 1; i <= meta.baseTxCount(); i++) {
            if (!presentSlots.contains("TX:" + i)) {
                assessments.save(Assessment.builder()
                        .schoolClass(schoolClass).term(term).subject(subject)
                        .title("TX" + i).assessmentType("TX").ordinal((short) i).build());
                createdAny = true;
            }
        }
        if (meta.hasStudyTopic()) {
            int cdOrd = meta.baseTxCount() + 1;
            if (!presentSlots.contains("TX:" + cdOrd)) {
                assessments.save(Assessment.builder()
                        .schoolClass(schoolClass).term(term).subject(subject)
                        .title("CĐ").assessmentType("TX").ordinal((short) cdOrd).build());
                createdAny = true;
            }
        }
        if (!presentSlots.contains("MIDTERM:1")) {
            assessments.save(Assessment.builder()
                    .schoolClass(schoolClass).term(term).subject(subject)
                    .title("Giữa kỳ").assessmentType("MIDTERM").ordinal((short) 1).build());
            createdAny = true;
        }
        if (!presentSlots.contains("FINAL:1")) {
            assessments.save(Assessment.builder()
                    .schoolClass(schoolClass).term(term).subject(subject)
                    .title("Cuối kỳ").assessmentType("FINAL").ordinal((short) 1).build());
            createdAny = true;
        }
        if (createdAny) {
            assessments.flush();
            recordAudit(p, "GRADEBOOK_INITIALIZED", classId + ":" + termId + ":" + subjectId);
        }
        return getGradebook(classId, subjectId, termId, p);
    }

    @Transactional
    public Tt22GradebookDto saveScores(Long classId, String subjectId, SaveGradebookScoresInput input, UserPrincipal p) {
        Long termId = input.termId();
        if (!access.teaches(p, classId, subjectId, termId)) {
            AcademicAccess.denied();
        }
        Subject[] subjHolder = new Subject[1];
        Term[] termHolder = new Term[1];
        var schoolClass = validateGradebookContext(classId, subjectId, termId, subjHolder, termHolder);
        SubjectMeta meta = toMeta(subjHolder[0], schoolClass, termHolder[0]);

        GradebookRow gb = loadGradebookRow(classId, termId, subjectId, true);
        if (gb == null) {
            throw new AppException(HttpStatus.CONFLICT, "GRADEBOOK_UNINITIALIZED", "Sổ điểm chưa được khởi tạo");
        }
        if (!"OPEN".equals(gb.status())) {
            throw new AppException(HttpStatus.CONFLICT, "GRADEBOOK_LOCKED", "Sổ điểm đã khóa hoặc công bố, không thể lưu trực tiếp");
        }
        version(input.version(), gb.version());

        var existingAssessments = assessments.findBySchoolClassIdAndTermIdAndSubjectIdOrderByAssessmentTypeAscOrdinalAscIdAsc(
                classId, termId, subjectId);
        List<ColumnDto> columns = buildColumns(meta, existingAssessments);
        Map<Long, Assessment> allowedAssessments = new HashMap<>();
        for (ColumnDto col : columns) {
            if (col.assessmentId() != null) {
                existingAssessments.stream().filter(a -> a.getId().equals(col.assessmentId())).findFirst()
                        .ifPresent(a -> allowedAssessments.put(a.getId(), a));
            }
        }

        Map<Long, Student> rosterMap = enrollments.findByClassEntityId(classId).stream()
                .filter(e -> "STUDYING".equals(e.getStatus()) || "GRADUATED".equals(e.getStatus()))
                .collect(Collectors.toMap(e -> e.getStudent().getId(), Enrollment::getStudent));

        Map<String, Score> existingCells = new HashMap<>();
        Map<String, String> effectiveFirstAbsence = new HashMap<>();
        if (!allowedAssessments.isEmpty()) {
            scores.findByAssessmentIdInOrderByAssessmentIdAscAttemptAsc(allowedAssessments.keySet())
                    .forEach(sc -> {
                        existingCells.put(sc.getAssessment().getId() + ":" + sc.getStudent().getId() + ":" + sc.getAttempt(), sc);
                        if (sc.getAttempt() == 1) {
                            effectiveFirstAbsence.put(sc.getAssessment().getId() + ":" + sc.getStudent().getId(),
                                    sc.getAbsenceType() == null ? "NONE" : sc.getAbsenceType());
                        }
                    });
        }
        for (CellScoreInput cell : input.scores()) {
            if (cell.attempt() != null && cell.attempt() == 1) {
                effectiveFirstAbsence.put(cell.assessmentId() + ":" + cell.studentId(),
                        cell.absenceType() == null ? "NONE" : cell.absenceType());
            }
        }

        Set<String> seenInBatch = new HashSet<>();
        Set<Long> affectedStudents = new LinkedHashSet<>();

        for (CellScoreInput cell : input.scores()) {
            if (!rosterMap.containsKey(cell.studentId())) {
                throw invalid("Học sinh không thuộc danh sách lớp");
            }
            Assessment a = allowedAssessments.get(cell.assessmentId());
            if (a == null) {
                throw invalid("Cột điểm không thuộc sổ điểm lớp–môn–kỳ này");
            }
            int attempt = cell.attempt();
            if (attempt < 1 || attempt > 2) {
                throw invalid("Lần kiểm tra chỉ nhận giá trị 1 hoặc 2");
            }
            if ("TX".equals(a.getAssessmentType()) && attempt > 1) {
                throw invalid("Cột điểm thường xuyên không có lần thi bù");
            }
            if (attempt == 2) {
                String l1Absence = effectiveFirstAbsence.get(cell.assessmentId() + ":" + cell.studentId());
                if (!"EXCUSED".equals(l1Absence)) {
                    throw invalid("Chỉ được nhập điểm kiểm tra bù (lần 2) khi học sinh vắng có phép (EXCUSED) ở lần 1 theo khoản 4 Điều 7 Thông tư 22/2021/TT-BGDĐT");
                }
            }
            String slotKey = cell.assessmentId() + ":" + cell.studentId() + ":" + attempt;
            if (!seenInBatch.add(slotKey)) {
                throw invalid("Ô điểm bị lặp lại trong cùng một lô lưu");
            }

            String absence = cell.absenceType() == null ? "NONE" : cell.absenceType();
            if (!"NONE".equals(absence)) {
                if (cell.absenceReason() == null || cell.absenceReason().isBlank()) {
                    throw invalid("Nhập vắng có phép hoặc không phép bắt buộc phải kèm lý do");
                }
                if (cell.value() != null || cell.commentValue() != null) {
                    throw invalid("Ô đánh dấu vắng không được đồng thời có điểm hoặc nhận xét");
                }
            } else {
                if (meta.mode() == Mode.SCORE) {
                    if (cell.commentValue() != null) {
                        throw invalid("Môn tính điểm không nhận giá trị nhận xét");
                    }
                    GradeService.validScore(cell.value());
                } else {
                    if (cell.value() != null || cell.commentValue() == null) {
                        throw invalid("Môn đánh giá bằng nhận xét chỉ nhận DAT hoặc CHUA_DAT");
                    }
                }
            }

            Score existing = existingCells.get(slotKey);
            if (existing == null) {
                if (cell.version() != null) {
                    throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Ô điểm chưa tồn tại nhưng yêu cầu gửi kèm phiên bản cũ");
                }
            } else {
                if (cell.version() == null) {
                    throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Cần truyền phiên bản hiện tại của ô điểm khi cập nhật");
                }
                version(cell.version(), existing.getVersion());
            }
            affectedStudents.add(cell.studentId());
        }

        Instant now = Instant.now();
        for (CellScoreInput cell : input.scores()) {
            String slotKey = cell.assessmentId() + ":" + cell.studentId() + ":" + cell.attempt();
            Score sc = existingCells.get(slotKey);
            if (sc == null) {
                sc = Score.builder()
                        .assessment(allowedAssessments.get(cell.assessmentId()))
                        .student(rosterMap.get(cell.studentId()))
                        .attempt(cell.attempt().shortValue())
                        .build();
            }
            String absence = cell.absenceType() == null ? "NONE" : cell.absenceType();
            sc.setAbsenceType(absence);
            sc.setAbsenceReason("NONE".equals(absence) ? null : cell.absenceReason().trim());
            sc.setValue("NONE".equals(absence) ? cell.value() : null);
            sc.setCommentValue("NONE".equals(absence) ? cell.commentValue() : null);
            sc.setEnteredBy(p.getId());
            sc.setEnteredAt(now);
            scores.save(sc);
        }
        scores.flush();

        bumpGradebookVersion(classId, termId, subjectId, gb.status(), gb.lockedAt(), gb.publishedAt(), gb.version());
        recomputeForClassSubjectTerm(schoolClass, termHolder[0], subjHolder[0], affectedStudents, null, p, false);
        recordAudit(p, "TT22_SCORES_SAVED", classId + ":" + termId + ":" + subjectId);
        return getGradebook(classId, subjectId, termId, p);
    }

    @Transactional
    public Tt22GradebookDto changeStatus(Long classId, String subjectId, GradebookStatusInput input, UserPrincipal p) {
        if (!isGiaoVu(p)) {
            AcademicAccess.denied();
        }
        Long termId = input.termId();
        Subject[] subjHolder = new Subject[1];
        Term[] termHolder = new Term[1];
        var schoolClass = validateGradebookContext(classId, subjectId, termId, subjHolder, termHolder);
        Term term = termHolder[0];
        Subject subject = subjHolder[0];

        GradebookRow gb = loadGradebookRow(classId, termId, subjectId, true);
        if (gb == null) {
            throw new AppException(HttpStatus.CONFLICT, "GRADEBOOK_UNINITIALIZED", "Sổ điểm chưa được khởi tạo");
        }
        version(input.version(), gb.version());

        Instant now = Instant.now();
        switch (input.action()) {
            case "LOCK" -> {
                if (!"OPEN".equals(gb.status())) {
                    throw new AppException(HttpStatus.CONFLICT, "INVALID_GRADEBOOK_STATE", "Chỉ có thể khóa sổ đang ở trạng thái OPEN");
                }
                List<StudentRow> roster = loadClassRoster(classId);
                if (roster.isEmpty()) {
                    throw invalid("Lớp chưa có học sinh để khóa sổ điểm");
                }
                Set<Long> allStudentIds = roster.stream().map(StudentRow::id).collect(Collectors.toCollection(LinkedHashSet::new));
                Map<Long, Result> computed = recomputeSubjectTermOnly(schoolClass, term, subject, allStudentIds, now);
                if (computed.values().stream().anyMatch(r -> !r.complete())) {
                    throw invalid("Sổ điểm còn học sinh thiếu điểm hoặc vắng có phép chưa thi bù, không thể khóa sổ");
                }
                bumpGradebookVersion(classId, termId, subjectId, "LOCKED", now, null, gb.version());
                recomputeStudentAggregates(schoolClass, term, allStudentIds, p, false);
                recordAudit(p, "GRADEBOOK_LOCKED", classId + ":" + termId + ":" + subjectId);
            }
            case "PUBLISH" -> {
                if (!"LOCKED".equals(gb.status())) {
                    throw new AppException(HttpStatus.CONFLICT, "INVALID_GRADEBOOK_STATE", "Chỉ có thể công bố sổ điểm từ trạng thái LOCKED");
                }
                bumpGradebookVersion(classId, termId, subjectId, "PUBLISHED", gb.lockedAt(), now, gb.version());
                jdbc.update("UPDATE assessments SET is_published = true, updated_at = now() WHERE class_id = ? AND term_id = ? AND subject_id = ?",
                        classId, termId, subjectId);
                recordAudit(p, "GRADEBOOK_PUBLISHED", classId + ":" + termId + ":" + subjectId);
                var firstAssessment = assessments.findBySchoolClassIdAndTermIdAndSubjectIdOrderByAssessmentTypeAscOrdinalAscIdAsc(
                        classId, termId, subjectId);
                if (!firstAssessment.isEmpty()) {
                    outbox.publishEvent("SCORES_PUBLISHED", "GRADING", firstAssessment.getFirst().getId().toString(), "{}");
                }
            }
            case "REOPEN" -> {
                if (!"LOCKED".equals(gb.status()) && !"PUBLISHED".equals(gb.status())) {
                    throw new AppException(HttpStatus.CONFLICT, "INVALID_GRADEBOOK_STATE", "Chỉ có thể mở lại sổ điểm đang LOCKED hoặc PUBLISHED");
                }
                if (input.reason() == null || input.reason().isBlank()) {
                    throw invalid("Mở lại sổ điểm đã khóa bắt buộc phải nhập lý do");
                }
                String oldStatus = gb.status();
                bumpGradebookVersion(classId, termId, subjectId, "OPEN", null, null, gb.version());
                jdbc.update("UPDATE assessments SET is_published = false, updated_at = now() WHERE class_id = ? AND term_id = ? AND subject_id = ?",
                        classId, termId, subjectId);
                jdbc.update("""
                        UPDATE subject_term_results SET locked_at = NULL
                        WHERE term_id = ? AND subject_id = ? AND student_id IN (
                            SELECT student_id FROM enrollments WHERE class_id = ?
                        )
                        """, termId, subjectId, classId);
                jdbc.update("UPDATE student_term_results SET locked_at = NULL WHERE class_id = ? AND term_id = ?", classId, termId);
                jdbc.update("UPDATE student_year_results SET locked_at = NULL WHERE class_id = ? AND academic_year_id = ?",
                        classId, schoolClass.getAcademicYear().getId());

                List<StudentRow> roster = loadClassRoster(classId);
                for (StudentRow st : roster) {
                    invalidateSignoffIfSigned(st.id(), schoolClass.getAcademicYear().getId(), p);
                }
                audit.recordChange(p.getId().toString(), "USER", "GRADEBOOK_REOPENED", "GRADING",
                        classId + ":" + termId + ":" + subjectId,
                        Map.of("status", oldStatus),
                        Map.of("status", "OPEN", "reason", input.reason().trim()));
            }
            default -> throw invalid("Thao tác trạng thái sổ không hợp lệ");
        }
        return getGradebook(classId, subjectId, termId, p);
    }

    private void bumpGradebookVersion(Long classId, Long termId, String subjectId, String status, Instant lockedAt, Instant publishedAt, long expectedVersion) {
        int updated = jdbc.update("""
                UPDATE gradebooks
                SET status = ?, locked_at = ?, published_at = ?, version = version + 1
                WHERE class_id = ? AND term_id = ? AND subject_id = ? AND version = ?
                """, status,
                lockedAt == null ? null : Timestamp.from(lockedAt),
                publishedAt == null ? null : Timestamp.from(publishedAt),
                classId, termId, subjectId, expectedVersion);
        if (updated != 1) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Sổ điểm đã được người khác cập nhật");
        }
    }

    @Override
    @Transactional
    public void onScoreUpdatedAfterLock(Score score, UserPrincipal actor) {
        Assessment a = score.getAssessment();
        ClassEntity schoolClass = a.getSchoolClass();
        Term term = a.getTerm();
        Subject subject = a.getSubject();
        GradebookRow gbRow = loadGradebookRow(schoolClass.getId(), term.getId(), subject.getId(), false);
        Instant lockedAt = gbRow == null ? null : gbRow.lockedAt();
        recomputeForClassSubjectTerm(schoolClass, term, subject, Set.of(score.getStudent().getId()), lockedAt, actor, true);
    }

    private void recomputeForClassSubjectTerm(
            ClassEntity schoolClass, Term term, Subject subject, Set<Long> studentIds,
            Instant lockedAt, UserPrincipal actor, boolean checkResign) {
        if (studentIds.isEmpty()) {
            return;
        }
        recomputeSubjectTermOnly(schoolClass, term, subject, studentIds, lockedAt);
        recomputeStudentAggregates(schoolClass, term, studentIds, actor, checkResign);
    }

    private Map<Long, Result> recomputeSubjectTermOnly(
            ClassEntity schoolClass, Term term, Subject subject, Set<Long> studentIds, Instant lockedAt) {
        SubjectMeta meta = toMeta(subject, schoolClass, term);
        var existingAssessments = assessments.findBySchoolClassIdAndTermIdAndSubjectIdOrderByAssessmentTypeAscOrdinalAscIdAsc(
                schoolClass.getId(), term.getId(), subject.getId());
        List<ColumnDto> columns = buildColumns(meta, existingAssessments);
        List<Long> aIds = columns.stream().map(ColumnDto::assessmentId).filter(Objects::nonNull).toList();

        Map<Long, Map<String, Score>> byStudent = new HashMap<>();
        if (!aIds.isEmpty()) {
            scores.findByAssessmentIdInOrderByAssessmentIdAscAttemptAsc(aIds).stream()
                    .filter(sc -> studentIds.contains(sc.getStudent().getId()))
                    .forEach(sc -> byStudent.computeIfAbsent(sc.getStudent().getId(), k -> new HashMap<>())
                            .put(sc.getAssessment().getId() + ":" + sc.getAttempt(), sc));
        }

        Map<Long, Result> results = new LinkedHashMap<>();
        for (Long studentId : studentIds) {
            Result res = calculateStudentSemester(meta, columns, byStudent.getOrDefault(studentId, Map.of()));
            results.put(studentId, res);
            jdbc.update("""
                    INSERT INTO subject_term_results (student_id, subject_id, term_id, avg_score, comment_value, is_complete, locked_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT (student_id, subject_id, term_id) DO UPDATE
                    SET avg_score = EXCLUDED.avg_score,
                        comment_value = EXCLUDED.comment_value,
                        is_complete = EXCLUDED.is_complete,
                        locked_at = COALESCE(EXCLUDED.locked_at, subject_term_results.locked_at)
                    """, studentId, subject.getId(), term.getId(),
                    res.average(), res.comment() == null ? null : res.comment().name(), res.complete(),
                    lockedAt == null ? null : Timestamp.from(lockedAt));
        }
        return results;
    }

    private List<SubjectMeta> loadClassSubjectsForTerm(ClassEntity schoolClass, Term term) {
        Long classId = schoolClass.getId();
        Long termId = term.getId();
        List<Subject> list = jdbc.query("""
                SELECT s.id
                FROM subjects s
                WHERE s.id <> 'CHUYEN_DE'
                  AND s.id IN (
                    SELECT subject_id FROM teaching_assignments WHERE class_id = ? AND (term_id = ? OR term_id IS NULL)
                    UNION
                    SELECT subject_id FROM gradebooks WHERE class_id = ? AND term_id = ?
                    UNION
                    SELECT subject_id FROM assessments WHERE class_id = ? AND term_id = ?
                )
                ORDER BY s.is_compulsory DESC, s.id ASC
                """, (rs, i) -> required(subjects.findById(rs.getString(1))),
                classId, termId, classId, termId, classId, termId);
        return list.stream().map(s -> toMeta(s, schoolClass, term)).toList();
    }

    private List<SubjectMeta> loadClassSubjectsForYear(ClassEntity schoolClass, List<Term> yearTerms) {
        Long classId = schoolClass.getId();
        Set<String> cdSubjects = loadStudyTopicSubjectsForClass(classId);
        Map<String, SubjectMeta> merged = new LinkedHashMap<>();
        for (Term t : yearTerms) {
            Long termId = t.getId();
            List<Subject> list = jdbc.query("""
                    SELECT s.id
                    FROM subjects s
                    WHERE s.id <> 'CHUYEN_DE'
                      AND s.id IN (
                        SELECT subject_id FROM teaching_assignments WHERE class_id = ? AND (term_id = ? OR term_id IS NULL)
                        UNION
                        SELECT subject_id FROM gradebooks WHERE class_id = ? AND term_id = ?
                        UNION
                        SELECT subject_id FROM assessments WHERE class_id = ? AND term_id = ?
                    )
                    ORDER BY s.is_compulsory DESC, s.id ASC
                    """, (rs, i) -> required(subjects.findById(rs.getString(1))),
                    classId, termId, classId, termId, classId, termId);
            for (Subject s : list) {
                Mode mode = modeOf(s);
                int ppy = periodsPerYearOf(s);
                int baseTx = Tt22Calculator.regularCount(mode, ppy);
                boolean hasCd = mode == Mode.SCORE && cdSubjects.contains(s.getId());
                merged.putIfAbsent(s.getId(), new SubjectMeta(s.getId(), s.getName(), mode, ppy, baseTx, hasCd, s.isCompulsory()));
            }
        }
        return List.copyOf(merged.values());
    }

    private void recomputeStudentAggregates(
            ClassEntity schoolClass, Term changedTerm, Set<Long> studentIds, UserPrincipal actor, boolean checkResign) {
        AcademicYear year = schoolClass.getAcademicYear();
        List<Term> yearTerms = terms.findByAcademicYearIdOrderByTermNumberAsc(year.getId());
        Term hk1 = yearTerms.stream().filter(t -> t.getTermNumber() == 1).findFirst().orElse(null);
        Term hk2 = yearTerms.stream().filter(t -> t.getTermNumber() == 2).findFirst().orElse(null);
        GradingRules.RuleSet rules = rulesFor(year.getEndDate());

        List<SubjectMeta> termSubjects = loadClassSubjectsForTerm(schoolClass, changedTerm);
        List<SubjectMeta> yearSubjects = loadClassSubjectsForYear(schoolClass, yearTerms);

        // A finalized summer reassessment is the effective annual revision. Semester grades stay intact.
        Set<Long> reviewedAnnual = Set.copyOf(jdbc.queryForList("""
                SELECT student_id FROM retest_cases WHERE academic_year_id=? AND class_id=?
                  AND status='FINALIZED' AND seed_key IS NULL
                """, Long.class, year.getId(), schoolClass.getId()));

        Map<Long, int[]> termAbsences = loadAbsencesByStudent(year.getId(), changedTerm.getStartDate(), changedTerm.getEndDate(), studentIds);
        Map<Long, int[]> yearAbsences = (hk1 != null && hk2 != null)
                ? loadAbsencesByStudent(year.getId(), year.getStartDate(), year.getEndDate(), studentIds)
                : Map.of();

        for (Long studentId : studentIds) {
            Map<String, StoredSubjectResult> termSubjMap = loadStudentSubjectTermResults(studentId, changedTerm.getId());
            List<Result> termCalcList = termSubjects.stream()
                    .map(m -> termSubjMap.getOrDefault(m.id(), new StoredSubjectResult(null, null, false, null)).toCalcResult())
                    .toList();

            Level termLearning = Tt22Calculator.learning(termCalcList, rules.learning());
            StoredTermSummary existingTerm = loadStudentTermSummary(studentId, changedTerm.getId());
            Level termConduct = existingTerm != null && existingTerm.conductResult() != null
                    ? Level.valueOf(existingTerm.conductResult()) : null;
            Award termAward = Tt22Calculator.award(termLearning, termConduct, termCalcList, rules.awards());
            int[] abs = termAbsences.getOrDefault(studentId, new int[]{0, 0});

            jdbc.update("""
                    INSERT INTO student_term_results (
                        student_id, term_id, class_id, learning_result, conduct_result,
                        excused_absences, unexcused_absences, homeroom_comment, title, rank_in_class, version
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0)
                    ON CONFLICT (student_id, term_id) DO UPDATE
                    SET class_id = EXCLUDED.class_id,
                        learning_result = EXCLUDED.learning_result,
                        excused_absences = EXCLUDED.excused_absences,
                        unexcused_absences = EXCLUDED.unexcused_absences,
                        title = EXCLUDED.title
                    """, studentId, changedTerm.getId(), schoolClass.getId(),
                    termLearning == null ? null : termLearning.name(),
                    termConduct == null ? null : termConduct.name(),
                    abs[0], abs[1],
                    existingTerm == null ? null : existingTerm.homeroomComment(),
                    termAward == null ? null : termAward.name());

            if (hk1 != null && hk2 != null && !reviewedAnnual.contains(studentId)) {
                Map<String, StoredSubjectResult> hk1Map = loadStudentSubjectTermResults(studentId, hk1.getId());
                Map<String, StoredSubjectResult> hk2Map = loadStudentSubjectTermResults(studentId, hk2.getId());
                List<Result> annualSubjResults = new ArrayList<>(yearSubjects.size());

                for (SubjectMeta m : yearSubjects) {
                    Result r1 = hk1Map.getOrDefault(m.id(), new StoredSubjectResult(null, null, false, null)).toCalcResult();
                    Result r2 = hk2Map.getOrDefault(m.id(), new StoredSubjectResult(null, null, false, null)).toCalcResult();
                    Result ry = Tt22Calculator.year(m.mode(), r1, r2);
                    annualSubjResults.add(ry);
                    jdbc.update("""
                            INSERT INTO subject_year_results (student_id, subject_id, academic_year_id, avg_score, comment_value, is_complete)
                            VALUES (?, ?, ?, ?, ?, ?)
                            ON CONFLICT (student_id, subject_id, academic_year_id) DO UPDATE
                            SET avg_score = EXCLUDED.avg_score,
                                comment_value = EXCLUDED.comment_value,
                                is_complete = EXCLUDED.is_complete
                            """, studentId, m.id(), year.getId(),
                            ry.average(), ry.comment() == null ? null : ry.comment().name(), ry.complete());
                }

                StoredTermSummary s1 = loadStudentTermSummary(studentId, hk1.getId());
                StoredTermSummary s2 = loadStudentTermSummary(studentId, hk2.getId());
                Level c1 = s1 != null && s1.conductResult() != null ? Level.valueOf(s1.conductResult()) : null;
                Level c2 = s2 != null && s2.conductResult() != null ? Level.valueOf(s2.conductResult()) : null;

                Level annualLearning = Tt22Calculator.learning(annualSubjResults, rules.learning());
                Level annualConduct = Tt22Calculator.yearConduct(c1, c2);
                Award annualAward = Tt22Calculator.award(annualLearning, annualConduct, annualSubjResults, rules.awards());

                int[] yearAbs = yearAbsences.get(studentId);
                int exc = yearAbs != null ? yearAbs[0]
                        : ((s1 != null && s1.excusedAbsences() != null ? s1.excusedAbsences() : 0)
                        + (s2 != null && s2.excusedAbsences() != null ? s2.excusedAbsences() : 0));
                int unexc = yearAbs != null ? yearAbs[1]
                        : ((s1 != null && s1.unexcusedAbsences() != null ? s1.unexcusedAbsences() : 0)
                        + (s2 != null && s2.unexcusedAbsences() != null ? s2.unexcusedAbsences() : 0));
                Promotion promo = Tt22Calculator.promotion(annualLearning, annualConduct, exc + unexc, rules.promotion());
                String dbPromo = promo == null ? null
                        : (promo == Promotion.REN_LUYEN_HE_VA_KIEM_TRA_LAI ? Promotion.REN_LUYEN_HE.name() : promo.name());
                String annualComment = s2 != null && s2.homeroomComment() != null ? s2.homeroomComment()
                        : (s1 != null ? s1.homeroomComment() : null);

                jdbc.update("""
                        INSERT INTO student_year_results (
                            student_id, academic_year_id, class_id, learning_result, conduct_result,
                            excused_absences, unexcused_absences, homeroom_comment, title, rank_in_class, promotion_status
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
                        ON CONFLICT (student_id, academic_year_id) DO UPDATE
                        SET class_id = EXCLUDED.class_id,
                            learning_result = EXCLUDED.learning_result,
                            conduct_result = EXCLUDED.conduct_result,
                            excused_absences = EXCLUDED.excused_absences,
                            unexcused_absences = EXCLUDED.unexcused_absences,
                            homeroom_comment = EXCLUDED.homeroom_comment,
                            title = EXCLUDED.title,
                            promotion_status = EXCLUDED.promotion_status
                        """, studentId, year.getId(), schoolClass.getId(),
                        annualLearning == null ? null : annualLearning.name(),
                        annualConduct == null ? null : annualConduct.name(),
                        exc, unexc, annualComment,
                        annualAward == null ? null : annualAward.name(),
                        dbPromo);
            }

            if (checkResign && actor != null) {
                invalidateSignoffIfSigned(studentId, year.getId(), actor);
            }
        }
    }

    private void invalidateSignoffIfSigned(Long studentId, Long academicYearId, UserPrincipal actor) {
        SignoffRow sign = loadSignoff(studentId, academicYearId);
        if (sign.signedBy() != null) {
            int nextRevision = sign.revision() + 1;
            jdbc.update("""
                    INSERT INTO transcript_signoffs (student_id, academic_year_id, revision, signed_by, signed_at)
                    VALUES (?, ?, ?, NULL, NULL)
                    ON CONFLICT (student_id, academic_year_id, revision) DO NOTHING
                    """, studentId, academicYearId, nextRevision);
            jdbc.update("UPDATE student_year_results SET locked_at = NULL WHERE student_id = ? AND academic_year_id = ?",
                    studentId, academicYearId);
            audit.recordChange(actor.getId().toString(), "USER", "TRANSCRIPT_NEEDS_RESIGN", "TRANSCRIPT",
                    studentId + ":" + academicYearId,
                    Map.of("revision", sign.revision(), "status", "SIGNED"),
                    Map.of("revision", nextRevision, "status", "NEEDS_RESIGN"));
        }
    }

    public ClassResultsDto getClassResults(Long classId, Long termId, UserPrincipal p) {
        if (!access.schoolReader(p) && !access.homeroom(p, classId)) {
            AcademicAccess.denied();
        }
        var schoolClass = required(classes.findById(classId));
        var term = required(terms.findById(termId));
        if (!schoolClass.getAcademicYear().getId().equals(term.getAcademicYear().getId())) {
            throw invalid("Lớp và học kỳ không cùng năm học");
        }

        List<StudentRow> roster = loadClassRoster(classId);
        List<SubjectMeta> classSubjects = loadClassSubjectsForTerm(schoolClass, term);
        Set<Long> studentIds = roster.stream().map(StudentRow::id).collect(Collectors.toSet());

        Map<Long, StoredTermSummary> summaries = loadClassTermSummaries(classId, termId);
        Map<Long, Map<String, StoredSubjectResult>> subjectResultsByStudent = loadBulkSubjectTermResults(termId, studentIds);
        Map<Long, int[]> absences = loadAbsencesByStudent(schoolClass.getAcademicYear().getId(), term.getStartDate(), term.getEndDate(), studentIds);

        boolean canEditConduct = access.homeroom(p, classId);

        List<ClassStudentResultDto> rows = new ArrayList<>(roster.size());
        for (StudentRow st : roster) {
            StoredTermSummary sum = summaries.get(st.id());
            Map<String, StoredSubjectResult> sMap = subjectResultsByStudent.getOrDefault(st.id(), Map.of());
            int[] abs = absences.getOrDefault(st.id(), new int[]{0, 0});
            boolean termLocked = sum != null && sum.lockedAt() != null;

            List<ClassSubjectSummaryDto> subjDtos = classSubjects.stream().map(m -> {
                StoredSubjectResult sr = sMap.get(m.id());
                return new ClassSubjectSummaryDto(m.id(), m.name(), m.mode().name(),
                        sr == null ? null : sr.average(), sr == null ? null : sr.commentValue(),
                        sr != null && sr.complete());
            }).toList();

            rows.add(new ClassStudentResultDto(
                    st.id(), st.studentCode(), st.fullName(),
                    sum == null ? null : sum.learningResult(),
                    sum == null ? null : sum.conductResult(),
                    sum == null ? null : sum.title(),
                    termLocked && sum.excusedAbsences() != null ? sum.excusedAbsences() : abs[0],
                    termLocked && sum.unexcusedAbsences() != null ? sum.unexcusedAbsences() : abs[1],
                    sum == null ? null : sum.homeroomComment(),
                    sum == null ? null : sum.lockedAt(),
                    sum == null ? 0L : sum.version(),
                    subjDtos));
        }

        return new ClassResultsDto(
                classId, schoolClass.getName(), termId, term.getTermNumber(),
                schoolClass.getAcademicYear().getId(), schoolClass.getAcademicYear().getName(),
                canEditConduct, rows);
    }

    @Transactional
    public ClassStudentResultDto updateConduct(Long classId, Long studentId, ConductInput input, UserPrincipal p) {
        if (!access.homeroom(p, classId)) {
            AcademicAccess.denied();
        }
        var schoolClass = required(classes.findById(classId));
        var term = required(terms.findById(input.termId()));
        if (!schoolClass.getAcademicYear().getId().equals(term.getAcademicYear().getId())) {
            throw invalid("Lớp và học kỳ không cùng năm học");
        }
        var enrollment = enrollments.findByStudentIdAndAcademicYearId(studentId, schoolClass.getAcademicYear().getId())
                .filter(e -> e.getClassEntity().getId().equals(classId))
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "STUDENT_NOT_IN_CLASS", "Không tìm thấy học sinh trong lớp"));

        SignoffRow sign = loadSignoff(studentId, schoolClass.getAcademicYear().getId());
        if (sign.signedBy() != null) {
            throw new AppException(HttpStatus.CONFLICT, "TRANSCRIPT_SIGNED",
                    "Học bạ năm học này đã được Hiệu trưởng ký duyệt, không thể sửa rèn luyện trực tiếp");
        }

        StoredTermSummary existing = loadStudentTermSummaryForUpdate(studentId, term.getId());
        if (existing != null && existing.lockedAt() != null) {
            throw new AppException(HttpStatus.CONFLICT, "CONDUCT_LOCKED", "Kết quả rèn luyện học kỳ này đã khóa");
        }
        long currentVer = existing == null ? 0L : existing.version();
        version(input.version(), currentVer);

        String trimmedComment = input.homeroomComment() == null || input.homeroomComment().isBlank()
                ? null : input.homeroomComment().trim();
        Map<Long, int[]> absMap = loadAbsencesByStudent(schoolClass.getAcademicYear().getId(), term.getStartDate(), term.getEndDate(), Set.of(studentId));
        int[] abs = absMap.getOrDefault(studentId, new int[]{0, 0});

        if (existing == null) {
            jdbc.update("""
                    INSERT INTO student_term_results (
                        student_id, term_id, class_id, conduct_result, homeroom_comment,
                        excused_absences, unexcused_absences, version
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)
                    """, studentId, term.getId(), classId, input.conductResult(), trimmedComment, abs[0], abs[1]);
        } else {
            int updated = jdbc.update("""
                    UPDATE student_term_results
                    SET class_id = ?, conduct_result = ?, homeroom_comment = ?, version = version + 1
                    WHERE student_id = ? AND term_id = ? AND version = ?
                    """, classId, input.conductResult(), trimmedComment, studentId, term.getId(), currentVer);
            if (updated != 1) {
                throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Dữ liệu rèn luyện đã được người khác cập nhật");
            }
        }

        recomputeStudentAggregates(schoolClass, term, Set.of(studentId), p, false);
        recordAudit(p, "CONDUCT_SAVED", classId + ":" + term.getId() + ":" + studentId);

        StoredTermSummary fresh = loadStudentTermSummary(studentId, term.getId());
        List<SubjectMeta> classSubjects = loadClassSubjectsForTerm(schoolClass, term);
        Map<String, StoredSubjectResult> sMap = loadStudentSubjectTermResults(studentId, term.getId());
        List<ClassSubjectSummaryDto> subjDtos = classSubjects.stream().map(m -> {
            StoredSubjectResult sr = sMap.get(m.id());
            return new ClassSubjectSummaryDto(m.id(), m.name(), m.mode().name(),
                    sr == null ? null : sr.average(), sr == null ? null : sr.commentValue(),
                    sr != null && sr.complete());
        }).toList();

        Student st = enrollment.getStudent();
        return new ClassStudentResultDto(
                st.getId(), st.getStudentCode(), st.getUser().getFullName(),
                fresh == null ? null : fresh.learningResult(),
                fresh == null ? input.conductResult() : fresh.conductResult(),
                fresh == null ? null : fresh.title(),
                fresh == null ? abs[0] : fresh.excusedAbsences(),
                fresh == null ? abs[1] : fresh.unexcusedAbsences(),
                fresh == null ? trimmedComment : fresh.homeroomComment(),
                fresh == null ? null : fresh.lockedAt(),
                fresh == null ? 1L : fresh.version(),
                subjDtos);
    }

    public TranscriptYearDto getStudentResults(Long studentId, Long academicYearId, UserPrincipal p) {
        Long targetYearId = academicYearId != null ? academicYearId
                : required(years.findByIsCurrentTrue()).getId();
        var year = required(years.findById(targetYearId));
        var student = findScopedStudent(studentId, targetYearId, p, false);
        var enrollment = enrollments.findByStudentIdAndAcademicYearId(student.getId(), targetYearId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "ENROLLMENT_NOT_FOUND", "Học sinh không có dữ liệu lớp trong năm học này"));

        ClassEntity schoolClass = enrollment.getClassEntity();
        boolean schoolReader = access.schoolReader(p);
        boolean personal = access.personalStudents(p).contains(studentId);
        boolean homeroom = access.homeroom(p, schoolClass.getId());

        Set<String> allowedSubjectsForTeacher = null;
        if (!schoolReader && !personal && !homeroom) {
            allowedSubjectsForTeacher = assignments.findByTeacherId(p.getId()).stream()
                    .filter(a -> a.getClassEntity().getId().equals(schoolClass.getId())
                            && a.getAcademicYear().getId().equals(targetYearId)
                            && access.teaches(p, schoolClass.getId(), a.getSubject().getId(),
                            a.getTerm() == null ? null : a.getTerm().getId()))
                    .map(a -> a.getSubject().getId())
                    .collect(Collectors.toSet());
            if (allowedSubjectsForTeacher.isEmpty()) {
                AcademicAccess.denied();
            }
        }

        return buildYearDto(student, enrollment, year, p, personal && !schoolReader && !homeroom, allowedSubjectsForTeacher);
    }

    public TranscriptDto getTranscript(Long studentId, Long filterYearId, UserPrincipal p) {
        boolean schoolReader = access.schoolReader(p);
        boolean personal = access.personalStudents(p).contains(studentId);
        List<Enrollment> allEnrollments = enrollments.findByStudentId(studentId).stream()
                .filter(e -> "STUDYING".equals(e.getStatus()) || "GRADUATED".equals(e.getStatus()))
                .sorted(Comparator.comparing(e -> e.getAcademicYear().getStartDate()))
                .toList();

        List<Enrollment> visibleEnrollments;
        if (schoolReader || personal) {
            if (!schoolReader && !personal) {
                AcademicAccess.denied();
            }
            visibleEnrollments = allEnrollments;
        } else {
            visibleEnrollments = allEnrollments.stream()
                    .filter(e -> access.homeroom(p, e.getClassEntity().getId()))
                    .toList();
            if (visibleEnrollments.isEmpty()) {
                AcademicAccess.denied();
            }
        }

        Student student = required(students.findById(studentId));
        if (visibleEnrollments.size() > 3) {
            visibleEnrollments = visibleEnrollments.subList(visibleEnrollments.size() - 3, visibleEnrollments.size());
        }
        if (filterYearId != null) {
            visibleEnrollments = visibleEnrollments.stream()
                    .filter(e -> e.getAcademicYear().getId().equals(filterYearId))
                    .toList();
            if (visibleEnrollments.isEmpty()) {
                throw new AppException(HttpStatus.NOT_FOUND, "TRANSCRIPT_YEAR_NOT_FOUND", "Không tìm thấy học bạ của năm học yêu cầu");
            }
        }

        boolean restrictToPublished = personal && !schoolReader;
        List<TranscriptYearDto> yearDtos = visibleEnrollments.stream()
                .map(e -> buildYearDto(student, e, e.getAcademicYear(), p, restrictToPublished, null))
                .toList();

        String moetId = jdbc.query("SELECT moet_student_id FROM students WHERE id = ?",
                rs -> rs.next() ? rs.getString(1) : null, studentId);

        return new TranscriptDto(
                new TranscriptStudentInfoDto(student.getId(), student.getStudentCode(), moetId,
                        student.getUser().getFullName(), student.getDateOfBirth()),
                yearDtos);
    }

    @Transactional
    public TranscriptYearDto signTranscript(Long studentId, Long academicYearId, SignTranscriptInput input, UserPrincipal p) {
        if (!canSignTranscript(p)) {
            AcademicAccess.denied();
        }
        var student = required(students.findById(studentId));
        var year = required(years.findById(academicYearId));
        var enrollment = enrollments.findByStudentIdAndAcademicYearId(studentId, academicYearId)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "ENROLLMENT_NOT_FOUND", "Không tìm thấy hồ sơ năm học của học sinh"));

        ClassEntity schoolClass = enrollment.getClassEntity();
        List<Term> yearTerms = terms.findByAcademicYearIdOrderByTermNumberAsc(academicYearId);
        if (yearTerms.size() < 2) {
            throw new AppException(HttpStatus.CONFLICT, "TRANSCRIPT_INCOMPLETE", "Năm học chưa đủ hai học kỳ để ký duyệt học bạ");
        }

        // Ensure aggregates are up to date before checking completeness
        for (Term t : yearTerms) {
            recomputeStudentAggregates(schoolClass, t, Set.of(studentId), p, false);
        }

        StoredAnnualSummary annual = loadStudentYearSummary(studentId, academicYearId);
        if (annual == null || annual.learningResult() == null || annual.conductResult() == null) {
            throw new AppException(HttpStatus.CONFLICT, "TRANSCRIPT_INCOMPLETE",
                    "Kết quả học tập hoặc rèn luyện cả năm chưa hoàn tất để ký duyệt");
        }

        for (Term t : yearTerms) {
            List<SubjectMeta> reqSubjects = loadClassSubjectsForTerm(schoolClass, t);
            for (SubjectMeta m : reqSubjects) {
                GradebookRow gbRow = loadGradebookRow(schoolClass.getId(), t.getId(), m.id(), false);
                if (gbRow == null || "OPEN".equals(gbRow.status())) {
                    throw new AppException(HttpStatus.CONFLICT, "GRADEBOOK_NOT_LOCKED",
                            "Còn sổ điểm bộ môn chưa khóa trong năm học (" + m.name() + " - " + t.getName() + "), không thể ký học bạ");
                }
            }
        }

        SignoffRow current = loadSignoffForUpdate(studentId, academicYearId);
        if (current.signedBy() != null) {
            throw new AppException(HttpStatus.CONFLICT, "ALREADY_SIGNED", "Phiên bản học bạ hiện tại đã được ký duyệt");
        }
        if (current.revision() != input.revision()) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Phiên bản học bạ (revision) không khớp");
        }

        Instant now = Instant.now();
        jdbc.update("""
                INSERT INTO transcript_signoffs (student_id, academic_year_id, revision, signed_by, signed_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (student_id, academic_year_id, revision) DO UPDATE
                SET signed_by = EXCLUDED.signed_by, signed_at = EXCLUDED.signed_at
                """, studentId, academicYearId, current.revision(), p.getId(), Timestamp.from(now));

        jdbc.update("UPDATE student_year_results SET locked_at = COALESCE(locked_at, ?) WHERE student_id = ? AND academic_year_id = ?",
                Timestamp.from(now), studentId, academicYearId);
        jdbc.update("""
                UPDATE student_term_results SET locked_at = COALESCE(locked_at, ?)
                WHERE student_id = ? AND term_id IN (SELECT id FROM terms WHERE academic_year_id = ?)
                """, Timestamp.from(now), studentId, academicYearId);

        audit.record(p.getId().toString(), "USER", "TRANSCRIPT_SIGNED", "TRANSCRIPT",
                studentId + ":" + academicYearId + ":r" + current.revision(), null, null,
                "{\"revision\":" + current.revision() + "}", "SUCCESS");

        return buildYearDto(student, enrollment, year, p, false, null);
    }

    @Transactional
    public String exportTranscriptHtml(Long studentId, Long academicYearId, UserPrincipal p) {
        TranscriptDto dto = getTranscript(studentId, academicYearId, p);
        audit.record(p.getId().toString(), "USER", "TRANSCRIPT_EXPORTED", "TRANSCRIPT",
                studentId + (academicYearId == null ? "" : ":" + academicYearId), null, null, null, "SUCCESS");
        return TranscriptHtmlRenderer.render(dto);
    }

    private Student findScopedStudent(Long studentId, Long yearId, UserPrincipal p, boolean homeroomOrSchoolOnly) {
        if (homeroomOrSchoolOnly) {
            if (!access.schoolReader(p) && !access.personalStudents(p).contains(studentId)) {
                var enr = enrollments.findByStudentIdAndAcademicYearId(studentId, yearId).orElse(null);
                if (enr == null || !access.homeroom(p, enr.getClassEntity().getId())) {
                    AcademicAccess.denied();
                }
            }
        } else {
            if (!access.schoolReader(p) && !access.personalStudents(p).contains(studentId)) {
                var enr = enrollments.findByStudentIdAndAcademicYearId(studentId, yearId).orElse(null);
                if (enr == null || (!access.homeroom(p, enr.getClassEntity().getId())
                        && assignments.findByTeacherId(p.getId()).stream()
                        .noneMatch(a -> a.getClassEntity().getId().equals(enr.getClassEntity().getId())
                                && a.getAcademicYear().getId().equals(yearId)))) {
                    AcademicAccess.denied();
                }
            }
        }
        return required(students.findById(studentId));
    }

    private TranscriptYearDto buildYearDto(
            Student student, Enrollment enrollment, AcademicYear year, UserPrincipal viewer,
            boolean publishedOnly, Set<String> teacherSubjectFilter) {
        ClassEntity schoolClass = enrollment.getClassEntity();
        List<Term> yearTerms = terms.findByAcademicYearIdOrderByTermNumberAsc(year.getId());
        List<Integer> chuyenDeTxTerms = rulesFor(year.getEndDate()).chuyenDeTxTerms();
        List<SubjectMeta> yearSubjects = loadClassSubjectsForYear(schoolClass, yearTerms);
        if (teacherSubjectFilter != null) {
            yearSubjects = yearSubjects.stream().filter(m -> teacherSubjectFilter.contains(m.id())).toList();
        }

        Map<String, String> gradebookStatuses = new HashMap<>();
        jdbc.query("SELECT term_id, subject_id, status FROM gradebooks WHERE class_id = ?", (rs) -> {
            gradebookStatuses.put(rs.getLong(1) + ":" + rs.getString(2), rs.getString(3));
        }, schoolClass.getId());

        Map<String, StoredSubjectResult> termResults = new HashMap<>();
        if (!yearTerms.isEmpty()) {
            List<Long> termIds = yearTerms.stream().map(Term::getId).toList();
            namedJdbc.query("""
                    SELECT term_id, subject_id, avg_score, comment_value, is_complete, locked_at
                    FROM subject_term_results
                    WHERE student_id = :studentId AND term_id IN (:termIds)
                    """, new MapSqlParameterSource().addValue("studentId", student.getId()).addValue("termIds", termIds),
                    (rs) -> {
                        termResults.put(rs.getLong(1) + ":" + rs.getString(2),
                                new StoredSubjectResult(rs.getBigDecimal(3), rs.getString(4), rs.getBoolean(5),
                                        rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant()));
                    });
        }

        // Load component scores for this student across all terms of this year in 1 indexed query
        record CompKey(long termId, String subjectId, String type, int ordinal, int attempt) {}
        record SlotKey(long termId, String subjectId, String type, int ordinal) {}
        Map<CompKey, Score> compScores = new HashMap<>();
        Set<SlotKey> publishedSlots = new HashSet<>();
        Set<String> termsWithAssessments = new HashSet<>();
        Set<String> publishedLegacySubjectTerms = new HashSet<>();
        if (!yearTerms.isEmpty()) {
            List<Long> termIds = yearTerms.stream().map(Term::getId).toList();
            namedJdbc.query("""
                    SELECT a.term_id, a.subject_id, a.assessment_type, a.ordinal, a.is_published
                    FROM assessments a
                    WHERE a.class_id = :classId AND a.term_id IN (:termIds)
                    """, new MapSqlParameterSource()
                            .addValue("classId", schoolClass.getId())
                            .addValue("termIds", termIds),
                    (rs) -> {
                        long tId = rs.getLong(1);
                        String subId = rs.getString(2);
                        termsWithAssessments.add(tId + ":" + subId);
                        if (rs.getBoolean(5)) {
                            publishedSlots.add(new SlotKey(tId, subId, rs.getString(3), rs.getInt(4)));
                        }
                    });
            namedJdbc.query("""
                    SELECT a.term_id, a.subject_id, a.assessment_type, a.ordinal, a.is_published,
                           s.id, s.attempt, s.value, s.absence_type, s.comment_value
                    FROM scores s
                    JOIN assessments a ON a.id = s.assessment_id
                    WHERE s.student_id = :studentId AND a.term_id IN (:termIds)
                    ORDER BY (a.class_id = :classId) ASC, s.id ASC
                    """, new MapSqlParameterSource()
                            .addValue("studentId", student.getId())
                            .addValue("classId", schoolClass.getId())
                            .addValue("termIds", termIds),
                    (rs) -> {
                        long tId = rs.getLong(1);
                        String subId = rs.getString(2);
                        termsWithAssessments.add(tId + ":" + subId);
                        if (rs.getBoolean(5)) {
                            publishedLegacySubjectTerms.add(tId + ":" + subId);
                            publishedSlots.add(new SlotKey(tId, subId, rs.getString(3), rs.getInt(4)));
                        }
                        Score sc = Score.builder()
                                .id(rs.getLong(6))
                                .attempt(rs.getShort(7))
                                .value(rs.getBigDecimal(8))
                                .absenceType(rs.getString(9))
                                .commentValue(rs.getString(10))
                                .build();
                        compScores.put(new CompKey(tId, subId, rs.getString(3), rs.getInt(4), rs.getInt(7)), sc);
                    });
        }

        Map<String, StoredSubjectResult> annualSubjResults = new HashMap<>();
        jdbc.query("""
                SELECT subject_id, avg_score, comment_value, is_complete
                FROM subject_year_results
                WHERE student_id = ? AND academic_year_id = ?
                """, (rs) -> {
            annualSubjResults.put(rs.getString(1),
                    new StoredSubjectResult(rs.getBigDecimal(2), rs.getString(3), rs.getBoolean(4), null));
        }, student.getId(), year.getId());

        boolean allYearSubjectsPublished = true;
        Map<Long, Boolean> allTermSubjectsPublished = new HashMap<>();
        for (Term t : yearTerms) {
            allTermSubjectsPublished.put(t.getId(), true);
        }

        List<TranscriptSubjectDto> subjectDtos = new ArrayList<>(yearSubjects.size());
        for (SubjectMeta m : yearSubjects) {
            List<SubjectTermEntryDto> termEntries = new ArrayList<>(yearTerms.size());
            boolean thisSubjectAllTermsPublished = yearTerms.size() >= 2;
            for (Term t : yearTerms) {
                String gbKey = t.getId() + ":" + m.id();
                int termTxCount = m.txCountForTerm(t.getTermNumber(), chuyenDeTxTerms);
                boolean isPub = "PUBLISHED".equals(gradebookStatuses.get(gbKey))
                        || (!gradebookStatuses.containsKey(gbKey) && publishedLegacySubjectTerms.contains(gbKey));
                if (!isPub) {
                    thisSubjectAllTermsPublished = false;
                    allYearSubjectsPublished = false;
                    allTermSubjectsPublished.put(t.getId(), false);
                }

                boolean hasPartialPublishedCells = publishedLegacySubjectTerms.contains(gbKey);
                StoredSubjectResult sr = termResults.get(gbKey);
                if (publishedOnly && !isPub && !hasPartialPublishedCells) {
                    termEntries.add(new SubjectTermEntryDto(
                            t.getId(), t.getTermNumber(), null, null, false, false, List.of(), null, null));
                } else if (publishedOnly && !isPub) {
                    // Đang học giữa kỳ (sổ OPEN nhưng GV đã công bố một phần cột TX/GK): chỉ trả các ô đã công bố, chưa có ĐTBmhk
                    List<BigDecimal> txScores = List.of();
                    BigDecimal gkScore = null;
                    BigDecimal ckScore = null;
                    if (m.mode() == Mode.SCORE) {
                        List<BigDecimal> txList = new ArrayList<>(termTxCount);
                        for (int ord = 1; ord <= termTxCount; ord++) {
                            boolean slotPub = publishedSlots.contains(new SlotKey(t.getId(), m.id(), "TX", ord));
                            Score tx1 = slotPub ? compScores.get(new CompKey(t.getId(), m.id(), "TX", ord, 1)) : null;
                            txList.add(slotPub ? effectiveNumericCell(tx1, null) : null);
                        }
                        txScores = Collections.unmodifiableList(txList);
                        if (publishedSlots.contains(new SlotKey(t.getId(), m.id(), "MIDTERM", 1))) {
                            gkScore = effectiveNumericCell(
                                    compScores.get(new CompKey(t.getId(), m.id(), "MIDTERM", 1, 1)),
                                    compScores.get(new CompKey(t.getId(), m.id(), "MIDTERM", 1, 2)));
                        }
                        if (publishedSlots.contains(new SlotKey(t.getId(), m.id(), "FINAL", 1))) {
                            ckScore = effectiveNumericCell(
                                    compScores.get(new CompKey(t.getId(), m.id(), "FINAL", 1, 1)),
                                    compScores.get(new CompKey(t.getId(), m.id(), "FINAL", 1, 2)));
                        }
                    }
                    termEntries.add(new SubjectTermEntryDto(
                            t.getId(), t.getTermNumber(), null, null, false, false, txScores, gkScore, ckScore));
                } else {
                    List<BigDecimal> txScores = List.of();
                    BigDecimal gkScore = null;
                    BigDecimal ckScore = null;
                    if (m.mode() == Mode.SCORE && termsWithAssessments.contains(gbKey)) {
                        List<BigDecimal> txList = new ArrayList<>(termTxCount);
                        for (int ord = 1; ord <= termTxCount; ord++) {
                            Score tx1 = compScores.get(new CompKey(t.getId(), m.id(), "TX", ord, 1));
                            txList.add(effectiveNumericCell(tx1, null));
                        }
                        txScores = Collections.unmodifiableList(txList);
                        gkScore = effectiveNumericCell(
                                compScores.get(new CompKey(t.getId(), m.id(), "MIDTERM", 1, 1)),
                                compScores.get(new CompKey(t.getId(), m.id(), "MIDTERM", 1, 2)));
                        ckScore = effectiveNumericCell(
                                compScores.get(new CompKey(t.getId(), m.id(), "FINAL", 1, 1)),
                                compScores.get(new CompKey(t.getId(), m.id(), "FINAL", 1, 2)));
                    }
                    termEntries.add(new SubjectTermEntryDto(
                            t.getId(), t.getTermNumber(),
                            sr == null ? null : sr.average(),
                            sr == null ? null : sr.commentValue(),
                            sr != null && sr.complete(),
                            isPub,
                            txScores, gkScore, ckScore));
                }
            }

            StoredSubjectResult yr = annualSubjResults.get(m.id());
            SubjectResultValueDto yearVal;
            if (publishedOnly && !thisSubjectAllTermsPublished) {
                yearVal = new SubjectResultValueDto(null, null, false);
            } else if (yr != null) {
                yearVal = new SubjectResultValueDto(yr.average(), yr.commentValue(), yr.complete());
            } else {
                yearVal = new SubjectResultValueDto(null, null, false);
            }

            subjectDtos.add(new TranscriptSubjectDto(m.id(), m.name(), m.mode().name(), termEntries, yearVal));
        }

        List<TermSummaryDto> termSummaryDtos = new ArrayList<>(yearTerms.size());
        for (Term t : yearTerms) {
            StoredTermSummary ts = loadStudentTermSummary(student.getId(), t.getId());
            boolean showTermSummary = !publishedOnly || Boolean.TRUE.equals(allTermSubjectsPublished.get(t.getId()));
            if (ts == null || !showTermSummary) {
                termSummaryDtos.add(new TermSummaryDto(
                        t.getId(), t.getTermNumber(), null, null, null, null, null, null,
                        ts == null ? 0L : ts.version(), null));
            } else {
                int[] liveTermAbs = ts.lockedAt() != null ? null
                        : loadAbsencesByStudent(year.getId(), t.getStartDate(), t.getEndDate(), Set.of(student.getId()))
                        .getOrDefault(student.getId(), new int[]{0, 0});
                termSummaryDtos.add(new TermSummaryDto(
                        t.getId(), t.getTermNumber(), ts.learningResult(), ts.conductResult(), ts.title(),
                        liveTermAbs != null ? liveTermAbs[0] : ts.excusedAbsences(),
                        liveTermAbs != null ? liveTermAbs[1] : ts.unexcusedAbsences(),
                        ts.homeroomComment(), ts.version(), ts.lockedAt()));
            }
        }

        StoredAnnualSummary annualRow = loadStudentYearSummary(student.getId(), year.getId());
        AnnualSummaryDto annualDto;
        if (annualRow == null || (publishedOnly && !allYearSubjectsPublished)) {
            annualDto = new AnnualSummaryDto(null, null, null, null, null, null, null, null, null, null);
        } else {
            int[] liveYearAbs = annualRow.lockedAt() != null ? null
                    : loadAbsencesByStudent(year.getId(), year.getStartDate(), year.getEndDate(), Set.of(student.getId()))
                    .getOrDefault(student.getId(), new int[]{0, 0});
            Integer effExcused = liveYearAbs != null ? liveYearAbs[0] : annualRow.excusedAbsences();
            Integer effUnexcused = liveYearAbs != null ? liveYearAbs[1] : annualRow.unexcusedAbsences();
            String effPromo = annualRow.promotionStatus();
            if (annualRow.lockedAt() == null && annualRow.learningResult() != null && annualRow.conductResult() != null) {
                int totalAbs = (effExcused == null ? 0 : effExcused) + (effUnexcused == null ? 0 : effUnexcused);
                Promotion livePromo = Tt22Calculator.promotion(
                        Level.valueOf(annualRow.learningResult()),
                        Level.valueOf(annualRow.conductResult()),
                        totalAbs,
                        rulesFor(year.getEndDate()).promotion());
                effPromo = livePromo == null ? null : livePromo.name();
            } else if ("REN_LUYEN_HE".equals(effPromo)
                    && "CHUA_DAT".equals(annualRow.learningResult())
                    && "CHUA_DAT".equals(annualRow.conductResult())) {
                effPromo = Promotion.REN_LUYEN_HE_VA_KIEM_TRA_LAI.name();
            }
            Boolean summerConduct = effPromo == null ? null
                    : ("REN_LUYEN_HE".equals(effPromo) || "REN_LUYEN_HE_VA_KIEM_TRA_LAI".equals(effPromo));
            Boolean retest = effPromo == null ? null
                    : ("KIEM_TRA_LAI".equals(effPromo) || "REN_LUYEN_HE_VA_KIEM_TRA_LAI".equals(effPromo));
            annualDto = new AnnualSummaryDto(
                    annualRow.learningResult(), annualRow.conductResult(), annualRow.title(),
                    effPromo, summerConduct, retest,
                    effExcused, effUnexcused,
                    annualRow.homeroomComment(), annualRow.lockedAt());
        }

        SignoffDto signoffDto = loadSignoff(student.getId(), year.getId()).toDto();

        Long openGradebooks = jdbc.queryForObject("""
                SELECT count(*) FROM gradebooks
                WHERE class_id = ? AND term_id IN (SELECT id FROM terms WHERE academic_year_id = ?)
                  AND status = 'OPEN'
                """, Long.class, schoolClass.getId(), year.getId());
        boolean readyToSign = yearTerms.size() >= 2
                && annualRow != null && annualRow.learningResult() != null && annualRow.conductResult() != null
                && (openGradebooks == null || openGradebooks == 0)
                && !"SIGNED".equals(signoffDto.status());

        TranscriptPermissionsDto perms = new TranscriptPermissionsDto(
                canSignTranscript(viewer) && readyToSign && teacherSubjectFilter == null,
                teacherSubjectFilter == null
        );

        return new TranscriptYearDto(
                year.getId(), year.getName(), schoolClass.getId(), schoolClass.getName(), schoolClass.getGradeLevel(),
                subjectDtos, termSummaryDtos, annualDto, signoffDto, perms);
    }

    private Map<Long, StoredSubjectResult> loadSubjectTermResults(Long termId, String subjectId) {
        Map<Long, StoredSubjectResult> map = new HashMap<>();
        jdbc.query("""
                SELECT student_id, avg_score, comment_value, is_complete, locked_at
                FROM subject_term_results WHERE term_id = ? AND subject_id = ?
                """, (rs) -> {
            map.put(rs.getLong(1), new StoredSubjectResult(
                    rs.getBigDecimal(2), rs.getString(3), rs.getBoolean(4),
                    rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant()));
        }, termId, subjectId);
        return map;
    }

    private Map<String, StoredSubjectResult> loadStudentSubjectTermResults(Long studentId, Long termId) {
        Map<String, StoredSubjectResult> map = new HashMap<>();
        jdbc.query("""
                SELECT subject_id, avg_score, comment_value, is_complete, locked_at
                FROM subject_term_results WHERE student_id = ? AND term_id = ?
                """, (rs) -> {
            map.put(rs.getString(1), new StoredSubjectResult(
                    rs.getBigDecimal(2), rs.getString(3), rs.getBoolean(4),
                    rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant()));
        }, studentId, termId);
        return map;
    }

    private Map<Long, Map<String, StoredSubjectResult>> loadBulkSubjectTermResults(Long termId, Set<Long> studentIds) {
        if (studentIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, Map<String, StoredSubjectResult>> map = new HashMap<>();
        namedJdbc.query("""
                SELECT student_id, subject_id, avg_score, comment_value, is_complete, locked_at
                FROM subject_term_results
                WHERE term_id = :termId AND student_id IN (:studentIds)
                """, new MapSqlParameterSource().addValue("termId", termId).addValue("studentIds", studentIds),
                (rs) -> {
                    map.computeIfAbsent(rs.getLong(1), k -> new HashMap<>()).put(rs.getString(2),
                            new StoredSubjectResult(rs.getBigDecimal(3), rs.getString(4), rs.getBoolean(5),
                                    rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant()));
                });
        return map;
    }

    private StoredTermSummary loadStudentTermSummary(Long studentId, Long termId) {
        return jdbc.query("""
                SELECT learning_result, conduct_result, excused_absences, unexcused_absences,
                       homeroom_comment, title, locked_at, version
                FROM student_term_results WHERE student_id = ? AND term_id = ?
                """, rs -> rs.next() ? new StoredTermSummary(
                rs.getString(1), rs.getString(2),
                rs.getObject(3, Integer.class), rs.getObject(4, Integer.class),
                rs.getString(5), rs.getString(6),
                rs.getTimestamp(7) == null ? null : rs.getTimestamp(7).toInstant(),
                rs.getLong(8)) : null, studentId, termId);
    }

    private StoredTermSummary loadStudentTermSummaryForUpdate(Long studentId, Long termId) {
        return jdbc.query("""
                SELECT learning_result, conduct_result, excused_absences, unexcused_absences,
                       homeroom_comment, title, locked_at, version
                FROM student_term_results WHERE student_id = ? AND term_id = ? FOR UPDATE
                """, rs -> rs.next() ? new StoredTermSummary(
                rs.getString(1), rs.getString(2),
                rs.getObject(3, Integer.class), rs.getObject(4, Integer.class),
                rs.getString(5), rs.getString(6),
                rs.getTimestamp(7) == null ? null : rs.getTimestamp(7).toInstant(),
                rs.getLong(8)) : null, studentId, termId);
    }

    private Map<Long, StoredTermSummary> loadClassTermSummaries(Long classId, Long termId) {
        Map<Long, StoredTermSummary> map = new HashMap<>();
        jdbc.query("""
                SELECT student_id, learning_result, conduct_result, excused_absences, unexcused_absences,
                       homeroom_comment, title, locked_at, version
                FROM student_term_results WHERE class_id = ? AND term_id = ?
                """, (rs) -> {
            map.put(rs.getLong(1), new StoredTermSummary(
                    rs.getString(2), rs.getString(3),
                    rs.getObject(4, Integer.class), rs.getObject(5, Integer.class),
                    rs.getString(6), rs.getString(7),
                    rs.getTimestamp(8) == null ? null : rs.getTimestamp(8).toInstant(),
                    rs.getLong(9)));
        }, classId, termId);
        return map;
    }

    private StoredAnnualSummary loadStudentYearSummary(Long studentId, Long academicYearId) {
        return jdbc.query("""
                SELECT learning_result, conduct_result, excused_absences, unexcused_absences,
                       homeroom_comment, title, promotion_status, locked_at
                FROM student_year_results WHERE student_id = ? AND academic_year_id = ?
                """, rs -> rs.next() ? new StoredAnnualSummary(
                rs.getString(1), rs.getString(2),
                rs.getObject(3, Integer.class), rs.getObject(4, Integer.class),
                rs.getString(5), rs.getString(6), rs.getString(7),
                rs.getTimestamp(8) == null ? null : rs.getTimestamp(8).toInstant()) : null,
                studentId, academicYearId);
    }

    private SignoffRow loadSignoff(Long studentId, Long academicYearId) {
        return jdbc.query("""
                SELECT t.revision, t.signed_by, u.full_name, t.signed_at,
                       EXISTS (SELECT 1 FROM transcript_signoffs p WHERE p.student_id = t.student_id AND p.academic_year_id = t.academic_year_id AND p.signed_by IS NOT NULL)
                FROM transcript_signoffs t
                LEFT JOIN users u ON u.id = t.signed_by
                WHERE t.student_id = ? AND t.academic_year_id = ?
                ORDER BY t.revision DESC LIMIT 1
                """, rs -> rs.next() ? new SignoffRow(
                rs.getInt(1), rs.getObject(2, Long.class), rs.getString(3),
                rs.getTimestamp(4) == null ? null : rs.getTimestamp(4).toInstant(),
                rs.getBoolean(5)) : new SignoffRow(1, null, null, null, false),
                studentId, academicYearId);
    }

    private SignoffRow loadSignoffForUpdate(Long studentId, Long academicYearId) {
        return jdbc.query("""
                SELECT t.revision, t.signed_by, NULL, t.signed_at,
                       EXISTS (SELECT 1 FROM transcript_signoffs p WHERE p.student_id = t.student_id AND p.academic_year_id = t.academic_year_id AND p.signed_by IS NOT NULL)
                FROM transcript_signoffs t
                WHERE t.student_id = ? AND t.academic_year_id = ?
                ORDER BY t.revision DESC LIMIT 1 FOR UPDATE
                """, rs -> rs.next() ? new SignoffRow(
                rs.getInt(1), rs.getObject(2, Long.class), null,
                rs.getTimestamp(4) == null ? null : rs.getTimestamp(4).toInstant(),
                rs.getBoolean(5)) : new SignoffRow(1, null, null, null, false),
                studentId, academicYearId);
    }

    private Map<Long, int[]> loadAbsencesByStudent(Long academicYearId, LocalDate from, LocalDate to, Set<Long> studentIds) {
        if (studentIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, int[]> map = new HashMap<>();
        namedJdbc.query("""
                SELECT d.student_id,
                       count(*) FILTER (WHERE d.day_status = 'EXCUSED_ABSENCE') AS excused,
                       count(*) FILTER (WHERE d.day_status = 'UNEXCUSED_ABSENCE') AS unexcused
                FROM (
                    SELECT r.student_id,
                           s.session_date,
                           CASE WHEN bool_or(r.status = 'UNEXCUSED_ABSENCE') THEN 'UNEXCUSED_ABSENCE'
                                ELSE 'EXCUSED_ABSENCE' END AS day_status
                    FROM attendance_records r
                    JOIN attendance_sessions s ON s.id = r.session_id
                    JOIN classes c ON c.id = s.class_id
                    WHERE c.academic_year_id = :academicYearId
                      AND s.session_date BETWEEN :fromDate AND :toDate
                      AND r.student_id IN (:studentIds)
                      AND r.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE')
                    GROUP BY r.student_id, s.session_date
                ) d
                GROUP BY d.student_id
                """, new MapSqlParameterSource()
                        .addValue("academicYearId", academicYearId)
                        .addValue("fromDate", from)
                        .addValue("toDate", to)
                        .addValue("studentIds", studentIds),
                (rs) -> {
                    map.put(rs.getLong(1), new int[]{rs.getInt(2), rs.getInt(3)});
                });
        return map;
    }

    public record ExcelCellMutation(
            String columnKey,
            int attempt,
            boolean clearCell,
            BigDecimal value,
            String commentValue,
            String absenceType,
            String defaultAbsenceReason) {}

    public record GradebookExcelApplyOutcome(
            int importedRows,
            int updatedCells,
            Tt22GradebookDto gradebook) {}

    public record ClassAnnualStudentExportRow(
            Long studentId,
            String studentCode,
            String fullName,
            String learningResult,
            String conductResult,
            String title,
            String promotionStatus,
            int excusedAbsences,
            int unexcusedAbsences,
            String homeroomComment,
            List<ClassSubjectSummaryDto> subjects) {}

    public record ClassAnnualExportDto(
            Long classId,
            String className,
            Long academicYearId,
            String academicYearName,
            String homeroomTeacherName,
            List<ClassAnnualStudentExportRow> students) {}

    @Transactional
    public GradebookExcelApplyOutcome applyExcelImport(
            Long classId,
            String subjectId,
            Long termId,
            long expectedVersion,
            Map<Long, List<ExcelCellMutation>> mutationsByStudent,
            String previewToken,
            UserPrincipal p) {
        if (!access.teaches(p, classId, subjectId, termId)) {
            AcademicAccess.denied();
        }
        Subject[] subjHolder = new Subject[1];
        Term[] termHolder = new Term[1];
        var schoolClass = validateGradebookContext(classId, subjectId, termId, subjHolder, termHolder);
        Subject subject = subjHolder[0];
        Term term = termHolder[0];
        SubjectMeta meta = toMeta(subject, schoolClass, term);

        GradebookRow gb = loadGradebookRow(classId, termId, subjectId, true);
        if (gb == null) {
            if (expectedVersion != 0L) {
                throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Sổ điểm đã được người khác cập nhật");
            }
            initializeGradebook(classId, subjectId, new InitializeGradebookInput(termId), p);
            gb = loadGradebookRow(classId, termId, subjectId, true);
        }
        if (gb == null) {
            throw new AppException(HttpStatus.CONFLICT, "GRADEBOOK_UNINITIALIZED", "Sổ điểm chưa được khởi tạo");
        }
        if (!"OPEN".equals(gb.status())) {
            throw new AppException(HttpStatus.CONFLICT, "GRADEBOOK_LOCKED",
                    "Sổ điểm đã khóa hoặc công bố, không thể nhập trực tiếp từ Excel. Vui lòng gửi yêu cầu sửa điểm.");
        }
        version(expectedVersion, gb.version());

        var existingAssessments = assessments.findBySchoolClassIdAndTermIdAndSubjectIdOrderByAssessmentTypeAscOrdinalAscIdAsc(
                classId, termId, subjectId);
        List<ColumnDto> columns = buildColumns(meta, existingAssessments);
        Map<String, Assessment> assessmentByColKey = new HashMap<>();
        for (ColumnDto col : columns) {
            if (col.assessmentId() != null) {
                existingAssessments.stream()
                        .filter(a -> a.getId().equals(col.assessmentId()))
                        .findFirst()
                        .ifPresent(a -> assessmentByColKey.put(col.key(), a));
            }
        }

        Map<Long, Student> rosterMap = enrollments.findByClassEntityId(classId).stream()
                .filter(e -> "STUDYING".equals(e.getStatus()) || "GRADUATED".equals(e.getStatus()))
                .collect(Collectors.toMap(e -> e.getStudent().getId(), Enrollment::getStudent, (a, b) -> a));

        List<Long> aIds = assessmentByColKey.values().stream().map(Assessment::getId).toList();
        Map<String, Score> existingCells = new HashMap<>();
        if (!aIds.isEmpty()) {
            scores.findByAssessmentIdInOrderByAssessmentIdAscAttemptAsc(aIds)
                    .forEach(sc -> existingCells.put(
                            sc.getAssessment().getId() + ":" + sc.getStudent().getId() + ":" + sc.getAttempt(), sc));
        }

        Instant now = Instant.now();
        int updatedCells = 0;
        Set<Long> affectedStudents = new LinkedHashSet<>();
        List<Score> toDelete = new ArrayList<>();
        List<Score> toSave = new ArrayList<>();

        for (Map.Entry<Long, List<ExcelCellMutation>> entry : mutationsByStudent.entrySet()) {
            Long studentId = entry.getKey();
            Student student = rosterMap.get(studentId);
            if (student == null) {
                throw invalid("Học sinh không thuộc danh sách lớp");
            }
            for (ExcelCellMutation mut : entry.getValue()) {
                Assessment a = assessmentByColKey.get(mut.columnKey());
                if (a == null) {
                    throw invalid("Cột điểm không thuộc sổ điểm lớp–môn–kỳ này: " + mut.columnKey());
                }
                String slotKey = a.getId() + ":" + studentId + ":" + mut.attempt();
                Score existing = existingCells.get(slotKey);

                if (mut.clearCell()) {
                    if (existing != null) {
                        toDelete.add(existing);
                        affectedStudents.add(studentId);
                        updatedCells++;
                    }
                    continue;
                }

                String nextAbsence = mut.absenceType() == null ? "NONE" : mut.absenceType();
                BigDecimal nextVal = "NONE".equals(nextAbsence) && mut.value() != null
                        ? mut.value().setScale(1, RoundingMode.HALF_UP) : null;
                String nextComment = "NONE".equals(nextAbsence) ? mut.commentValue() : null;

                if (existing != null && isSameScoreCell(existing, nextAbsence, nextVal, nextComment)) {
                    continue;
                }

                Score sc = existing;
                if (sc == null) {
                    sc = Score.builder()
                            .assessment(a)
                            .student(student)
                            .attempt((short) mut.attempt())
                            .build();
                }
                sc.setAbsenceType(nextAbsence);
                if ("NONE".equals(nextAbsence)) {
                    sc.setAbsenceReason(null);
                } else if (existing != null && nextAbsence.equals(existing.getAbsenceType())
                        && existing.getAbsenceReason() != null && !existing.getAbsenceReason().isBlank()) {
                    sc.setAbsenceReason(existing.getAbsenceReason());
                } else {
                    sc.setAbsenceReason(mut.defaultAbsenceReason() != null && !mut.defaultAbsenceReason().isBlank()
                            ? mut.defaultAbsenceReason().trim() : "Nhập từ bảng điểm Excel");
                }
                sc.setValue(nextVal);
                sc.setCommentValue(nextComment);
                sc.setEnteredBy(p.getId());
                sc.setEnteredAt(now);
                toSave.add(sc);
                affectedStudents.add(studentId);
                updatedCells++;
            }
        }

        if (!toDelete.isEmpty()) {
            scores.deleteAll(toDelete);
            scores.flush();
        }
        if (!toSave.isEmpty()) {
            scores.saveAll(toSave);
            scores.flush();
        }

        bumpGradebookVersion(classId, termId, subjectId, gb.status(), gb.lockedAt(), gb.publishedAt(), gb.version());
        if (!affectedStudents.isEmpty()) {
            recomputeForClassSubjectTerm(schoolClass, term, subject, affectedStudents, null, p, false);
        }

        String auditPayload = "{\"previewToken\":\"" + (previewToken == null ? "" : previewToken)
                + "\",\"importedRows\":" + mutationsByStudent.size()
                + ",\"updatedCells\":" + updatedCells + "}";
        audit.record(p.getId().toString(), "USER", "GRADEBOOK_EXCEL_IMPORTED", "GRADING",
                classId + ":" + termId + ":" + subjectId, null, null, auditPayload, "SUCCESS");

        return new GradebookExcelApplyOutcome(
                mutationsByStudent.size(),
                updatedCells,
                getGradebook(classId, subjectId, termId, p));
    }

    private static boolean isSameScoreCell(Score existing, String nextAbsence, BigDecimal nextVal, String nextComment) {
        String curAbsence = existing.getAbsenceType() == null ? "NONE" : existing.getAbsenceType();
        if (!Objects.equals(curAbsence, nextAbsence)) {
            return false;
        }
        if (!"NONE".equals(nextAbsence)) {
            return true;
        }
        boolean sameVal = (existing.getValue() == null && nextVal == null)
                || (existing.getValue() != null && nextVal != null && existing.getValue().compareTo(nextVal) == 0);
        return sameVal && Objects.equals(existing.getCommentValue(), nextComment);
    }

    public ClassAnnualExportDto getClassAnnualResultsForExport(Long classId, UserPrincipal p) {
        if (!access.schoolReader(p) && !access.homeroom(p, classId)) {
            AcademicAccess.denied();
        }
        var schoolClass = required(classes.findById(classId));
        AcademicYear year = schoolClass.getAcademicYear();
        List<Term> yearTerms = terms.findByAcademicYearIdOrderByTermNumberAsc(year.getId());
        List<StudentRow> roster = loadClassRoster(classId);
        List<SubjectMeta> yearSubjects = loadClassSubjectsForYear(schoolClass, yearTerms);
        Set<Long> studentIds = roster.stream().map(StudentRow::id).collect(Collectors.toSet());

        Map<Long, Map<String, StoredSubjectResult>> annualSubjectsByStudent = new HashMap<>();
        if (!studentIds.isEmpty()) {
            namedJdbc.query("""
                    SELECT student_id, subject_id, avg_score, comment_value, is_complete
                    FROM subject_year_results
                    WHERE academic_year_id = :yearId AND student_id IN (:studentIds)
                    """, new MapSqlParameterSource().addValue("yearId", year.getId()).addValue("studentIds", studentIds),
                    (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
                        annualSubjectsByStudent.computeIfAbsent(rs.getLong(1), k -> new HashMap<>())
                                .put(rs.getString(2), new StoredSubjectResult(
                                        rs.getBigDecimal(3), rs.getString(4), rs.getBoolean(5), null));
                    });
        }

        Map<Long, StoredAnnualSummary> annualSummaries = new HashMap<>();
        jdbc.query("""
                SELECT student_id, learning_result, conduct_result, excused_absences, unexcused_absences,
                       homeroom_comment, title, promotion_status, locked_at
                FROM student_year_results WHERE class_id = ? AND academic_year_id = ?
                """, (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
            annualSummaries.put(rs.getLong(1), new StoredAnnualSummary(
                    rs.getString(2), rs.getString(3),
                    rs.getObject(4, Integer.class), rs.getObject(5, Integer.class),
                    rs.getString(6), rs.getString(7), rs.getString(8),
                    rs.getTimestamp(9) == null ? null : rs.getTimestamp(9).toInstant()));
        }, classId, year.getId());

        Map<Long, int[]> liveYearAbsences = loadAbsencesByStudent(year.getId(), year.getStartDate(), year.getEndDate(), studentIds);
        GradingRules.RuleSet rules = rulesFor(year.getEndDate());

        List<ClassAnnualStudentExportRow> rows = new ArrayList<>(roster.size());
        for (StudentRow st : roster) {
            StoredAnnualSummary sum = annualSummaries.get(st.id());
            Map<String, StoredSubjectResult> sMap = annualSubjectsByStudent.getOrDefault(st.id(), Map.of());
            int[] liveAbs = liveYearAbsences.getOrDefault(st.id(), new int[]{0, 0});
            boolean locked = sum != null && sum.lockedAt() != null;
            int exc = locked && sum.excusedAbsences() != null ? sum.excusedAbsences() : liveAbs[0];
            int unexc = locked && sum.unexcusedAbsences() != null ? sum.unexcusedAbsences() : liveAbs[1];

            String effPromo = sum == null ? null : sum.promotionStatus();
            if (sum != null && !locked && sum.learningResult() != null && sum.conductResult() != null) {
                Promotion livePromo = Tt22Calculator.promotion(
                        Level.valueOf(sum.learningResult()),
                        Level.valueOf(sum.conductResult()),
                        exc + unexc,
                        rules.promotion());
                effPromo = livePromo == null ? null : livePromo.name();
            } else if (sum != null && "REN_LUYEN_HE".equals(effPromo)
                    && "CHUA_DAT".equals(sum.learningResult())
                    && "CHUA_DAT".equals(sum.conductResult())) {
                effPromo = Promotion.REN_LUYEN_HE_VA_KIEM_TRA_LAI.name();
            }

            List<ClassSubjectSummaryDto> subjDtos = yearSubjects.stream().map(m -> {
                StoredSubjectResult sr = sMap.get(m.id());
                return new ClassSubjectSummaryDto(m.id(), m.name(), m.mode().name(),
                        sr == null ? null : sr.average(), sr == null ? null : sr.commentValue(),
                        sr != null && sr.complete());
            }).toList();

            rows.add(new ClassAnnualStudentExportRow(
                    st.id(), st.studentCode(), st.fullName(),
                    sum == null ? null : sum.learningResult(),
                    sum == null ? null : sum.conductResult(),
                    sum == null ? null : sum.title(),
                    effPromo,
                    exc, unexc,
                    sum == null ? null : sum.homeroomComment(),
                    subjDtos));
        }

        String homeroomName = schoolClass.getHomeroomTeacher() != null
                ? schoolClass.getHomeroomTeacher().getFullName() : "Chưa phân công";
        return new ClassAnnualExportDto(
                classId, schoolClass.getName(), year.getId(), year.getName(), homeroomName, rows);
    }

    private void recordAudit(UserPrincipal p, String action, String resourceId) {
        audit.record(p.getId().toString(), "USER", action, "GRADING", resourceId, null, null, null, "SUCCESS");
    }
}
