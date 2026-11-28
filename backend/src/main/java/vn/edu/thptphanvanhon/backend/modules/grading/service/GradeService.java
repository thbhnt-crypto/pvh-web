package vn.edu.thptphanvanhon.backend.modules.grading.service;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.ClassEntityRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.EnrollmentRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.SubjectRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.TermRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.GradeDtos.*;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.*;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service
@Transactional(readOnly = true)
public class GradeService {
    private final AssessmentRepository assessments;
    private final ScoreRepository scores;
    private final ScoreChangeRequestRepository requests;
    private final ClassEntityRepository classes;
    private final TermRepository terms;
    private final SubjectRepository subjects;
    private final EnrollmentRepository enrollments;
    private final AcademicAccess access;
    private final AuditService audit;
    private final OutboxService outbox;
    private final StoredFileRepository files;
    private final GradebookRepository gradebooks;
    private final ObjectProvider<GradeChangeCallbacks> callbacks;

    @Autowired
    public GradeService(
            AssessmentRepository assessments,
            ScoreRepository scores,
            ScoreChangeRequestRepository requests,
            ClassEntityRepository classes,
            TermRepository terms,
            SubjectRepository subjects,
            EnrollmentRepository enrollments,
            AcademicAccess access,
            AuditService audit,
            OutboxService outbox,
            StoredFileRepository files,
            GradebookRepository gradebooks,
            ObjectProvider<GradeChangeCallbacks> callbacks) {
        this.assessments = assessments;
        this.scores = scores;
        this.requests = requests;
        this.classes = classes;
        this.terms = terms;
        this.subjects = subjects;
        this.enrollments = enrollments;
        this.access = access;
        this.audit = audit;
        this.outbox = outbox;
        this.files = files;
        this.gradebooks = gradebooks;
        this.callbacks = callbacks;
    }

    public GradeService(
            AssessmentRepository assessments,
            ScoreRepository scores,
            ScoreChangeRequestRepository requests,
            ClassEntityRepository classes,
            TermRepository terms,
            SubjectRepository subjects,
            EnrollmentRepository enrollments,
            AcademicAccess access,
            AuditService audit,
            OutboxService outbox,
            StoredFileRepository files) {
        this(assessments, scores, requests, classes, terms, subjects, enrollments, access, audit, outbox, files, null, null);
    }

    public static int weight(String type) {
        return switch (type) {
            case "ORAL", "QUIZ15", "TX" -> 1;
            case "TEST1", "MIDTERM" -> 2;
            case "FINAL" -> 3;
            default -> throw invalid("Loại cột điểm không hợp lệ");
        };
    }

    public static String normalizeTt22Type(String type) {
        return switch (type) {
            case "ORAL", "QUIZ15", "TEST1", "TX" -> "TX";
            case "MIDTERM" -> "MIDTERM";
            case "FINAL" -> "FINAL";
            default -> throw invalid("Loại cột điểm không hợp lệ");
        };
    }

    private static String legacyDisplayType(Assessment a) {
        return a.getLegacyAssessmentType() != null ? a.getLegacyAssessmentType() : a.getAssessmentType();
    }

    public static void validScore(BigDecimal value) {
        if (value == null || value.compareTo(BigDecimal.ZERO) < 0
                || value.compareTo(BigDecimal.TEN) > 0 || value.stripTrailingZeros().scale() > 1) {
            throw invalid("Điểm phải trong khoảng 0–10, bước 0.1");
        }
    }

    public static BigDecimal average(List<StudentGradeCell> cells) {
        BigDecimal numerator = BigDecimal.ZERO;
        int denominator = 0;
        for (var c : cells) {
            if (c.value() != null) {
                numerator = numerator.add(c.value().multiply(BigDecimal.valueOf(c.weight())));
                denominator += c.weight();
            }
        }
        return denominator == 0 ? null : numerator.divide(BigDecimal.valueOf(denominator), 1, RoundingMode.HALF_UP);
    }

    private void event(UserPrincipal p, String action, Long id) {
        audit.record(p.getId().toString(), "USER", action, "GRADING", id.toString(), null, null, null, "SUCCESS");
        outbox.publishEvent(action, "GRADING", id.toString(), "{}");
    }

    private boolean isGradebookLocked(Assessment a) {
        if (gradebooks == null || a.getSchoolClass() == null || a.getTerm() == null || a.getSubject() == null) {
            return false;
        }
        return gradebooks.findById(new GradebookId(
                        a.getSchoolClass().getId(), a.getTerm().getId(), a.getSubject().getId()))
                .map(g -> "LOCKED".equals(g.getStatus()) || "PUBLISHED".equals(g.getStatus()))
                .orElse(false);
    }

    private boolean isGradebookPublished(Assessment a) {
        if (gradebooks == null || a.getSchoolClass() == null || a.getTerm() == null || a.getSubject() == null) {
            return false;
        }
        return gradebooks.findById(new GradebookId(
                        a.getSchoolClass().getId(), a.getTerm().getId(), a.getSubject().getId()))
                .map(g -> "PUBLISHED".equals(g.getStatus()))
                .orElse(false);
    }

    private void assertGradebookOpenForLegacyWrite(Long classId, Long termId, String subjectId) {
        if (gradebooks == null) {
            return;
        }
        gradebooks.findForUpdate(classId, termId, subjectId).ifPresent(g -> {
            if (!"OPEN".equals(g.getStatus())) {
                throw new AppException(HttpStatus.CONFLICT, "GRADEBOOK_LOCKED",
                        "Sổ điểm đã khóa hoặc công bố. Cần gửi đề xuất sửa điểm.");
            }
        });
    }

    private void ensureOpenGradebook(Long classId, Long termId, String subjectId) {
        if (gradebooks == null) {
            return;
        }
        var id = new GradebookId(classId, termId, subjectId);
        if (gradebooks.findById(id).isEmpty()) {
            gradebooks.saveAndFlush(Gradebook.builder().id(id).status("OPEN").build());
        }
    }

    private AssessmentDto dto(Assessment a) {
        String displayType = legacyDisplayType(a);
        boolean published = a.isPublished() || isGradebookPublished(a);
        return new AssessmentDto(a.getId(), a.getSchoolClass().getId(), a.getTerm().getId(),
                a.getSubject().getId(), a.getSubject().getName(), a.getTitle(),
                displayType, weight(displayType), published, a.getVersion());
    }

    private ScoreDto dto(Score s) {
        return new ScoreDto(s.getId(), s.getAssessment().getId(), s.getStudent().getId(),
                s.getStudent().getStudentCode(), s.getStudent().getUser().getFullName(),
                effectiveLegacyScore(s), s.getVersion());
    }

    private static BigDecimal effectiveLegacyScore(Score s) {
        if ("UNEXCUSED".equals(s.getAbsenceType()) && s.getValue() == null && s.getCommentValue() == null) {
            return BigDecimal.ZERO.setScale(1, RoundingMode.UNNECESSARY);
        }
        return s.getValue();
    }

    private static Score selectEffectiveAttempt(List<Score> attempts) {
        Score first = null;
        Score second = null;
        for (Score s : attempts) {
            if (s.getAttempt() == 2) {
                second = s;
            } else {
                first = s;
            }
        }
        if (first != null && "EXCUSED".equals(first.getAbsenceType()) && second != null) {
            if ("UNEXCUSED".equals(second.getAbsenceType())
                    || ("NONE".equals(second.getAbsenceType())
                    && (second.getValue() != null || second.getCommentValue() != null))) {
                return second;
            }
        }
        return first;
    }

    private void write(Assessment a, UserPrincipal p) {
        access.teachSubject(p, a.getSchoolClass().getId(), a.getSubject().getId(), a.getTerm().getId());
    }

    public GradebookDto gradebook(Long classId, Long termId, String subjectId, UserPrincipal p) {
        if (!access.schoolReader(p) && !access.homeroom(p, classId) && !access.teaches(p, classId, subjectId, termId)) {
            AcademicAccess.denied();
        }
        var filtered = assessments.findBySchoolClassIdAndTermIdOrderById(classId, termId).stream()
                .filter(a -> a.getSubject().getId().equals(subjectId)).toList();
        List<Score> effectiveScores = new ArrayList<>();
        for (Assessment a : filtered) {
            Map<Long, List<Score>> byStudent = new LinkedHashMap<>();
            scores.findByAssessmentId(a.getId())
                    .forEach(s -> byStudent.computeIfAbsent(s.getStudent().getId(), k -> new ArrayList<>()).add(s));
            byStudent.values().forEach(list -> {
                Score chosen = selectEffectiveAttempt(list);
                if (chosen != null) {
                    effectiveScores.add(chosen);
                }
            });
        }
        Map<Long, List<StudentGradeCell>> perStudent = new LinkedHashMap<>();
        effectiveScores.forEach(s -> {
            String type = legacyDisplayType(s.getAssessment());
            boolean published = s.getAssessment().isPublished() || isGradebookPublished(s.getAssessment());
            perStudent.computeIfAbsent(s.getStudent().getId(), k -> new ArrayList<>())
                    .add(new StudentGradeCell(s.getAssessment().getId(), s.getAssessment().getTitle(),
                            type, weight(type), published, effectiveLegacyScore(s)));
        });
        Map<Long, BigDecimal> averages = new LinkedHashMap<>();
        perStudent.forEach((id, cells) -> averages.put(id, average(cells)));
        return new GradebookDto(classId, termId, subjectId,
                filtered.stream().map(this::dto).toList(),
                effectiveScores.stream().map(this::dto).toList(),
                averages);
    }

    public List<AssessmentDto> assessments(Long classId, Long termId, String subjectId, UserPrincipal p) {
        return gradebook(classId, termId, subjectId, p).assessments();
    }

    @Transactional
    public AssessmentDto createAssessment(AssessmentInput input, UserPrincipal p) {
        access.teachSubject(p, input.classId(), input.subjectId(), input.termId());
        var c = required(classes.findById(input.classId()));
        var t = required(terms.findById(input.termId()));
        if (!c.getAcademicYear().getId().equals(t.getAcademicYear().getId())) {
            throw invalid("Lớp và học kỳ không cùng năm học");
        }
        var subject = required(subjects.findById(input.subjectId()));
        assertGradebookOpenForLegacyWrite(c.getId(), t.getId(), subject.getId());
        ensureOpenGradebook(c.getId(), t.getId(), subject.getId());
        String tt22Type = normalizeTt22Type(input.assessmentType());
        String legacyType = "TX".equals(input.assessmentType()) ? null : input.assessmentType();
        short nextOrdinal = (short) (assessments.findMaxOrdinal(c.getId(), t.getId(), subject.getId(), tt22Type) + 1);
        var a = assessments.saveAndFlush(Assessment.builder()
                .schoolClass(c)
                .term(t)
                .subject(subject)
                .title(input.title().trim())
                .assessmentType(tt22Type)
                .legacyAssessmentType(legacyType)
                .ordinal(nextOrdinal)
                .build());
        event(p, "ASSESSMENT_CREATED", a.getId());
        return dto(a);
    }

    @Transactional
    public GradebookDto saveScores(ScoreBatch input, UserPrincipal p) {
        var a = required(assessments.findForUpdate(input.assessmentId()));
        write(a, p);
        version(input.version(), a.getVersion());
        assertGradebookOpenForLegacyWrite(a.getSchoolClass().getId(), a.getTerm().getId(), a.getSubject().getId());
        if (a.isPublished()) {
            throw new AppException(HttpStatus.CONFLICT, "SCORES_PUBLISHED", "Điểm đã công bố. Cần gửi đề xuất sửa điểm.");
        }
        if ("COMMENT".equals(a.getSubject().getEvaluationMode())) {
            throw invalid("Môn đánh giá bằng nhận xét không nhận điểm số");
        }
        var roster = enrollments.findByClassEntityId(a.getSchoolClass().getId()).stream()
                .filter(e -> "STUDYING".equals(e.getStatus()) || "GRADUATED".equals(e.getStatus()))
                .collect(java.util.stream.Collectors.toMap(e -> e.getStudent().getId(), e -> e.getStudent()));
        Map<Long, Score> existing = new HashMap<>();
        scores.findByAssessmentId(a.getId()).stream()
                .filter(s -> s.getAttempt() == 1)
                .forEach(s -> existing.put(s.getStudent().getId(), s));
        Set<Long> seen = new HashSet<>();
        for (var entry : input.scores()) {
            validScore(entry.value());
            if (!roster.containsKey(entry.studentId()) || !seen.add(entry.studentId())) {
                throw invalid("Học sinh ngoài lớp hoặc bị trùng trong batch");
            }
            var old = existing.get(entry.studentId());
            if (old != null) {
                if (entry.version() == null) {
                    throw invalid("Cần phiên bản điểm hiện tại");
                }
                version(entry.version(), old.getVersion());
            }
        }
        ensureOpenGradebook(a.getSchoolClass().getId(), a.getTerm().getId(), a.getSubject().getId());
        List<Score> savedScores = new ArrayList<>();
        for (var entry : input.scores()) {
            var s = existing.getOrDefault(entry.studentId(),
                    Score.builder().assessment(a).student(roster.get(entry.studentId())).attempt((short) 1).build());
            s.setValue(entry.value());
            s.setAbsenceType("NONE");
            s.setAbsenceReason(null);
            s.setCommentValue(null);
            s.setEnteredBy(p.getId());
            s.setEnteredAt(Instant.now());
            savedScores.add(scores.save(s));
        }
        a.setUpdatedAt(Instant.now());
        assessments.saveAndFlush(a);
        scores.flush();
        if (callbacks != null) {
            var cb = callbacks.getIfAvailable();
            if (cb != null && !savedScores.isEmpty()) {
                cb.onScoreUpdatedAfterLock(savedScores.getFirst(), p);
            }
        }
        event(p, "SCORES_SAVED", a.getId());
        return gradebook(a.getSchoolClass().getId(), a.getTerm().getId(), a.getSubject().getId(), p);
    }

    @Transactional
    public AssessmentDto publish(Long id, long expected, UserPrincipal p) {
        var a = required(assessments.findForUpdate(id));
        write(a, p);
        version(expected, a.getVersion());
        var roster = enrollments.findByClassEntityId(a.getSchoolClass().getId()).stream()
                .filter(e -> "STUDYING".equals(e.getStatus()))
                .map(e -> e.getStudent().getId())
                .collect(java.util.stream.Collectors.toSet());
        var entered = scores.findByAssessmentId(id).stream()
                .filter(s -> s.getAttempt() == 1)
                .map(s -> s.getStudent().getId())
                .collect(java.util.stream.Collectors.toSet());
        if (roster.isEmpty() || !entered.containsAll(roster)) {
            throw invalid("Cần nhập đủ điểm của danh sách lớp trước khi công bố cột điểm");
        }
        if (!a.isPublished()) {
            a.setPublished(true);
            assessments.saveAndFlush(a);
            event(p, "SCORES_PUBLISHED", id);
        }
        return dto(a);
    }

    public StudentGrades studentGrades(Long studentId, Long termId, UserPrincipal p) {
        var term = required(terms.findById(termId));
        access.readStudent(p, studentId, term.getAcademicYear().getId());
        var enrollment = required(enrollments.findByStudentIdAndAcademicYearId(studentId, term.getAcademicYear().getId()));
        boolean personal = access.personalStudents(p).contains(studentId);
        var available = assessments.findBySchoolClassIdAndTermIdOrderById(enrollment.getClassEntity().getId(), termId).stream()
                .filter(a -> (!personal || a.isPublished() || isGradebookPublished(a))
                        && access.canReadSubject(p, studentId, a.getSchoolClass().getId(), a.getSubject().getId(), termId))
                .toList();
        Map<Long, List<Score>> byAssessment = new LinkedHashMap<>();
        scores.findStudentTerm(studentId, termId)
                .forEach(s -> byAssessment.computeIfAbsent(s.getAssessment().getId(), k -> new ArrayList<>()).add(s));
        Map<Long, Score> actual = new HashMap<>();
        byAssessment.forEach((aId, list) -> {
            Score chosen = selectEffectiveAttempt(list);
            if (chosen != null) {
                actual.put(aId, chosen);
            }
        });
        Map<String, List<Assessment>> grouped = new LinkedHashMap<>();
        available.forEach(a -> grouped.computeIfAbsent(a.getSubject().getId(), k -> new ArrayList<>()).add(a));
        var result = grouped.entrySet().stream().map(e -> {
            var cells = e.getValue().stream().map(a -> {
                String type = legacyDisplayType(a);
                boolean published = a.isPublished() || isGradebookPublished(a);
                BigDecimal val = actual.containsKey(a.getId()) ? effectiveLegacyScore(actual.get(a.getId())) : null;
                return new StudentGradeCell(a.getId(), a.getTitle(), type, weight(type), published, val);
            }).toList();
            return new SubjectGrade(e.getKey(), e.getValue().getFirst().getSubject().getName(), cells, average(cells));
        }).toList();
        return new StudentGrades(studentId, termId,
                "Theo Thông tư 22/2021/TT-BGDĐT (tương thích ngược giao diện cũ): ĐĐGtx hệ số 1, ĐĐGgk hệ số 2, ĐĐGck hệ số 3.",
                result);
    }

    private ChangeDto dto(ScoreChangeRequest r) {
        var s = r.getScore();
        return new ChangeDto(r.getId(), s.getId(), s.getStudent().getId(), s.getStudent().getUser().getFullName(),
                s.getAssessment().getSubject().getName(), s.getAssessment().getTitle(),
                r.getOldValue(), r.getNewValue(), r.getOldCommentValue(), r.getNewCommentValue(),
                r.getReason(), r.getRequesterId(), r.getEvidenceFileId(), r.getStatus(),
                r.getReviewerId(), r.getReviewNotes(), r.getReviewedAt(), r.getVersion());
    }

    @Transactional
    public ChangeDto requestChange(ChangeInput input, UserPrincipal p) {
        var initial = required(scores.findById(input.scoreId()));
        var a = required(assessments.findForUpdate(initial.getAssessment().getId()));
        write(a, p);
        var score = required(scores.findById(input.scoreId()));
        version(input.version(), score.getVersion());

        boolean commentMode = "COMMENT".equals(a.getSubject().getEvaluationMode());
        if (commentMode) {
            if (input.newValue() != null || input.newCommentValue() == null) {
                throw invalid("Môn nhận xét cần gửi newCommentValue (DAT/CHUA_DAT) và để trống newValue");
            }
        } else {
            if (input.newCommentValue() != null) {
                throw invalid("Môn tính điểm không dùng nhận xét Đạt/Chưa đạt");
            }
            validScore(input.newValue());
        }

        if (!a.isPublished() && !isGradebookLocked(a)) {
            throw invalid("Cột hoặc sổ điểm chưa khóa/công bố có thể sửa trực tiếp");
        }
        if (requests.existsByScoreIdAndStatus(score.getId(), "PENDING")) {
            throw new AppException(HttpStatus.CONFLICT, "PENDING_CHANGE_EXISTS", "Điểm này đang có đề xuất chờ duyệt");
        }
        if (input.evidenceFileId() != null) {
            var file = required(files.findById(input.evidenceFileId()));
            if (!p.getId().toString().equals(file.getUploadedBy()) || file.isPublic()) {
                AcademicAccess.denied();
            }
            if (!Set.of("application/pdf", "image/png", "image/jpeg").contains(file.getContentType())) {
                throw invalid("Minh chứng chỉ nhận PDF, PNG hoặc JPEG");
            }
        }
        var r = requests.saveAndFlush(ScoreChangeRequest.builder()
                .score(score)
                .scoreVersion(score.getVersion())
                .oldValue(score.getValue())
                .newValue(input.newValue())
                .oldCommentValue(score.getCommentValue())
                .newCommentValue(input.newCommentValue())
                .reason(input.reason().trim())
                .requesterId(p.getId())
                .evidenceFileId(input.evidenceFileId())
                .build());
        event(p, "SCORE_CHANGE_REQUESTED", r.getId());
        return dto(r);
    }

    public Page<ChangeDto> changes(String status, int page, int size, UserPrincipal p) {
        if (page < 1 || size < 1 || size > 100) {
            throw invalid("Phân trang không hợp lệ");
        }
        boolean manager = access.schoolReader(p);
        Specification<ScoreChangeRequest> spec = (root, q, cb) -> cb.and(
                manager ? cb.conjunction() : cb.equal(root.get("requesterId"), p.getId()),
                status == null || status.isBlank() ? cb.conjunction() : cb.equal(root.get("status"), status));
        return requests.findAll(spec, PageRequest.of(page - 1, size, Sort.by(Sort.Direction.DESC, "id"))).map(this::dto);
    }

    public boolean canDownloadEvidence(UUID fileId, UserPrincipal p) {
        return access.schoolReader(p) && requests.existsByEvidenceFileId(fileId);
    }

    @Transactional
    public ChangeDto resolve(Long id, ResolveInput input, UserPrincipal p) {
        access.manage(p);
        var r = required(requests.findById(id));
        required(assessments.findForUpdate(r.getScore().getAssessment().getId()));
        version(input.version(), r.getVersion());
        if (r.getRequesterId().equals(p.getId())) {
            throw invalid("Không tự duyệt đề xuất sửa điểm");
        }
        if (!"PENDING".equals(r.getStatus())) {
            throw new AppException(HttpStatus.CONFLICT, "CHANGE_RESOLVED", "Đề xuất đã được xử lý");
        }
        Map<String, Object> before = new LinkedHashMap<>();
        before.put("status", r.getStatus());
        before.put("scoreId", r.getScore().getId());
        before.put("value", r.getScore().getValue());
        before.put("commentValue", r.getScore().getCommentValue());

        if ("APPROVED".equals(input.status())) {
            version(r.getScoreVersion(), r.getScore().getVersion());
            r.getScore().setValue(r.getNewValue());
            r.getScore().setCommentValue(r.getNewCommentValue());
            r.getScore().setAbsenceType("NONE");
            r.getScore().setAbsenceReason(null);
            r.getScore().setEnteredBy(r.getRequesterId());
            r.getScore().setEnteredAt(Instant.now());
        }
        r.setStatus(input.status());
        r.setReviewerId(p.getId());
        r.setReviewedAt(Instant.now());
        r.setReviewNotes(input.reviewNotes().trim());
        requests.saveAndFlush(r);
        scores.flush();

        if ("APPROVED".equals(input.status()) && callbacks != null) {
            var cb = callbacks.getIfAvailable();
            if (cb != null) {
                cb.onScoreUpdatedAfterLock(r.getScore(), p);
            }
        }

        Map<String, Object> after = new LinkedHashMap<>();
        after.put("status", r.getStatus());
        after.put("scoreId", r.getScore().getId());
        after.put("value", r.getScore().getValue());
        after.put("commentValue", r.getScore().getCommentValue());
        after.put("reviewNotes", r.getReviewNotes());

        audit.recordChange(p.getId().toString(), "USER", "SCORE_CHANGE_" + input.status(),
                "GRADING", id.toString(), before, after);
        outbox.publishEvent("SCORE_CHANGE_" + input.status(), "GRADING", id.toString(), "{}");
        return dto(r);
    }
}
