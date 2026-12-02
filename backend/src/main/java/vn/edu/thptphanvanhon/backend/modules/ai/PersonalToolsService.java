package vn.edu.thptphanvanhon.backend.modules.ai;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.AcademicYear;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Enrollment;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Term;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.AcademicYearRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.EnrollmentRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.TermRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.Tt22GradingDtos.*;
import vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService;
import vn.edu.thptphanvanhon.backend.modules.grading.service.ScheduleService;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22GradingService;
import vn.edu.thptphanvanhon.backend.modules.library.PhysicalLibraryService;
import vn.edu.thptphanvanhon.backend.modules.timetable.TimetableDtos.EntryDto;
import vn.edu.thptphanvanhon.backend.modules.timetable.TimetableDtos.MyTimetableDto;
import vn.edu.thptphanvanhon.backend.modules.timetable.TimetableDtos.PeriodDto;
import vn.edu.thptphanvanhon.backend.modules.timetable.TimetableService;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;

@Service
@Transactional(readOnly = true)
public class PersonalToolsService {
    private static final ZoneId SCHOOL_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private static final Pattern STUDENT_NAME_LOOKUP_PATTERN = Pattern.compile(
            "\\b(diem|ket qua|hoc luc|hoc ba|chuyen can|diem danh|vang|nghi|ho so|sach|thoi khoa bieu|lich hoc)\\b"
            + "(?:\\s+\\S+){0,4}?\\s+\\b(ban|hoc sinh)\\s+"
            + "(?!(?:khac|lop|minh|dang|trong|nam|hoc|nao|cua|em|toi|chung|toan|truong|khoi|gioi|xuat|sac|kha|dat|kem|yeu|trung|binh|cap|thpt|theo|tai|tren|ve|voi|khi|neu|la|co|khong|duoc|phai|can|da|chua|muon|tra|noi|quy|thong|tu|dieu)\\b)"
            + "([a-z]{2,}(?:\\s+[a-z]{2,}){1,3})");
    private static final Pattern TEACHER_EM_NAME_PATTERN = Pattern.compile(
            "\\b(diem|ket qua|hoc luc|hoc ba|chuyen can|diem danh|ho so)\\s+(?:cua\\s+)?em\\s+"
            + "(?!(?:hoc|nam|hien|hom|ngay|tuan|bao|nhieu|the|nao|la|gi|khi|da|chua|trong|dang|muon|nghi|vang|co|o|tai|theo)\\b)"
            + "([a-z]{2,}\\s+[a-z]{2,}(?:\\s+[a-z]{2,})?)");

    private static final Comparator<EntryDto> TIMETABLE_ENTRY_ORDER = Comparator
            .comparingInt(EntryDto::dayOfWeek)
            .thenComparingInt(e -> "MORNING".equals(e.session()) ? 0 : ("AFTERNOON".equals(e.session()) ? 1 : 2))
            .thenComparingInt(EntryDto::periodNo)
            .thenComparing(e -> e.className() == null ? "" : e.className());

    private final AcademicAccess access;
    private final GradeService grades;
    private final AttendanceService attendance;
    private final ScheduleService schedules;
    private final EnrollmentRepository enrollments;

    // Các service nghiệp vụ bổ sung cho Tầng 1 Trợ lý AI (nullable khi gọi từ unit test 5-tham-số cũ)
    private final JdbcTemplate jdbc;
    private final AcademicYearRepository years;
    private final TermRepository terms;
    private final Tt22GradingService tt22Grading;
    private final TimetableService timetableService;
    private final PhysicalLibraryService physicalLibrary;
    private final AuditService audit;

    public PersonalToolsService(
            AcademicAccess access,
            GradeService grades,
            AttendanceService attendance,
            ScheduleService schedules,
            EnrollmentRepository enrollments) {
        this(access, grades, attendance, schedules, enrollments, null, null, null, null, null, null, null);
    }

    @Autowired
    public PersonalToolsService(
            AcademicAccess access,
            GradeService grades,
            AttendanceService attendance,
            ScheduleService schedules,
            EnrollmentRepository enrollments,
            JdbcTemplate jdbc,
            AcademicYearRepository years,
            TermRepository terms,
            Tt22GradingService tt22Grading,
            TimetableService timetableService,
            PhysicalLibraryService physicalLibrary,
            AuditService audit) {
        this.access = access;
        this.grades = grades;
        this.attendance = attendance;
        this.schedules = schedules;
        this.enrollments = enrollments;
        this.jdbc = jdbc;
        this.years = years;
        this.terms = terms;
        this.tt22Grading = tt22Grading;
        this.timetableService = timetableService;
        this.physicalLibrary = physicalLibrary;
        this.audit = audit;
    }

    public enum Tool { GRADES, ATTENDANCE, SCHEDULE }

    public record Request(@NotNull Tool tool, @NotNull @Positive Long studentId,
                          @Positive Long termId, @Positive Long academicYearId,
                          LocalDate fromDate, LocalDate toDate,
                          @Min(1) Integer page, @Min(1) @Max(100) Integer size) {}

    public record Result(Tool tool, Long studentId, Object result) {}

    public Result execute(Request request, UserPrincipal actor) {
        int page = request.page() == null ? 1 : request.page();
        int size = request.size() == null ? 20 : request.size();
        if (page < 1 || size < 1 || size > 100) throw invalid("Phân trang không hợp lệ");
        if (request.tool() == Tool.GRADES && request.termId() == null)
            throw invalid("Chọn học kỳ để xem điểm");
        if (request.tool() == Tool.SCHEDULE && request.academicYearId() == null)
            throw invalid("Chọn năm học để xem lịch");
        if (request.tool() != Tool.GRADES && (request.fromDate() == null || request.toDate() == null
                || request.fromDate().isAfter(request.toDate())
                || ChronoUnit.DAYS.between(request.fromDate(), request.toDate()) > 366))
            throw invalid("Chọn khoảng ngày hợp lệ, tối đa 366 ngày");

        Long yearId = request.tool() == Tool.SCHEDULE ? request.academicYearId() : null;
        access.readStudent(actor, request.studentId(), yearId);
        Object result = switch (request.tool()) {
            case GRADES -> grades.studentGrades(request.studentId(), request.termId(), actor);
            case ATTENDANCE -> attendance.records(null, request.studentId(), request.fromDate(),
                    request.toDate(), null, page, size, actor);
            case SCHEDULE -> {
                var enrollment = required(enrollments.findByStudentIdAndAcademicYearId(request.studentId(), yearId));
                yield schedules.list("teaching", enrollment.getClassEntity().getId(),
                        request.fromDate().atStartOfDay(SCHOOL_ZONE).toInstant(),
                        request.toDate().plusDays(1).atStartOfDay(SCHOOL_ZONE).toInstant().minusNanos(1),
                        page, size, actor);
            }
        };
        access.readStudent(actor, request.studentId(), yearId);
        return new Result(request.tool(), request.studentId(), result);
    }

    // =========================================================================
    // TẦNG 1 TRỢ LÝ AI NHÀ TRƯỜNG — DỮ LIỆU CÁ NHÂN & TỔNG HỢP THEO ĐÚNG QUYỀN
    // =========================================================================

    public boolean isPersonalQuestionForPublicChannel(String rawQuestion, String norm) {
        if (AiTextUtils.extractStudentCode(rawQuestion) != null) {
            return true;
        }
        if (STUDENT_NAME_LOOKUP_PATTERN.matcher(norm).find()) {
            return true;
        }
        if (isAbsenceLimitRegulationQuestion(norm)
                && !AiTextUtils.containsAny(norm, "cua em", "cua toi", "cua con", "con toi")) {
            return false;
        }
        if (AiTextUtils.containsAny(norm,
                "cua em", "cua toi", "cua con", "con toi", "diem cua", "hoc ba cua",
                "thoi khoa bieu cua", "ho so cua", "sach em", "em nghi", "em vang", "toi day")) {
            return true;
        }
        return isPersonalOrSchoolLiveIntent(norm) && !isPublicRegulationQuestion(norm);
    }

    public boolean isAbsenceLimitRegulationQuestion(String norm) {
        if (AiTextUtils.containsAny(norm,
                "o lai lop", "luu ban", "khong duoc len lop", "duoc len lop", "xet len lop",
                "nghi qua bao nhieu", "nghi toi da", "vang toi da", "nghi hoc qua")) {
            return true;
        }
        return AiTextUtils.containsAny(norm, "nghi", "nghi hoc", "vang", "vang hoc")
                && AiTextUtils.containsAny(norm, "thi phai", "thi bi", "bao nhieu buoi thi", "may buoi thi", "quy dinh", "thong tu");
    }

    public Optional<String> buildOneLinePersonalAbsenceNote(UserPrincipal viewer) {
        if (jdbc == null || viewer == null) {
            return Optional.empty();
        }
        Long targetId = null;
        if (access.role(viewer, "student")) {
            targetId = viewer.getId();
        } else if (access.role(viewer, "guardian")) {
            Set<Long> ch = access.personalStudents(viewer);
            ch.remove(viewer.getId());
            if (!ch.isEmpty()) {
                targetId = ch.stream().sorted().findFirst().orElse(null);
            }
        }
        if (targetId == null) {
            return Optional.empty();
        }
        AcademicYear curYear = years.findByIsCurrentTrue().orElse(null);
        if (curYear == null) {
            return Optional.empty();
        }
        List<Map<String, Object>> stuRows = jdbc.queryForList(
                "SELECT st.student_code, u.full_name FROM students st JOIN users u ON u.id = st.id WHERE st.id = ?",
                targetId);
        if (stuRows.isEmpty()) {
            return Optional.empty();
        }
        String label = stuRows.getFirst().get("full_name") + " (" + stuRows.getFirst().get("student_code") + ")";
        Map<String, Object> dayCounts = queryDayAbsenceCounts(curYear.getId(), targetId);
        int exc = ((Number) dayCounts.get("excused")).intValue();
        int unexc = ((Number) dayCounts.get("unexcused")).intValue();
        int totalAbs = exc + unexc;
        String yearName = AiTextUtils.cleanAcademicDisplayName(curYear.getName());
        return Optional.of("*(Đối chiếu cá nhân năm học " + yearName + " của " + label + ": đã nghỉ **"
                + totalAbs + "/45 buổi** — Có phép: " + exc + ", Không phép: " + unexc + ".)*");
    }

    @Transactional
    public Optional<AiService.Answer> tryAnswerPersonalQuestion(
            String rawQuestion,
            Long requestedStudentId,
            List<AiService.SessionTurn> history,
            UserPrincipal viewer) {
        if (jdbc == null) {
            return Optional.empty();
        }
        String norm = AiTextUtils.normalizeAscii(rawQuestion);
        if (norm.isEmpty()) {
            return Optional.empty();
        }

        // Kiểm tra câu hỏi nối tiếp mơ hồ ("Thế ngày mai thì sao?", "Còn môn Văn?"):
        // CHỈ lấy ý định từ lượt ĐƯỢC TRẢ LỜI (status = ANSWERED) gần nhất; nếu lượt liền trước bị từ chối hoặc không có ngữ cảnh -> CLARIFY ngay!
        if (isContextDependentFollowUp(norm)) {
            if (history == null || history.isEmpty()) {
                return Optional.of(clarifyAnswer(viewer));
            }
            AiService.SessionTurn lastTurn = history.getLast();
            if (!"ANSWERED".equals(lastTurn.status())) {
                return Optional.of(clarifyAnswer(viewer));
            }
            String enriched = enrichWithAnsweredTurn(norm, lastTurn);
            if (enriched.equals(norm)) {
                return Optional.of(clarifyAnswer(viewer));
            }
            norm = enriched;
        } else if (history != null && !history.isEmpty() && "ANSWERED".equals(history.getLast().status())) {
            norm = enrichWithAnsweredTurn(norm, history.getLast());
        }

        final String effectiveNorm = norm;
        boolean mentionsPersonalTarget = isPersonalOrSchoolLiveIntent(effectiveNorm);

        // 1. Chặn từ khóa hỏi dữ liệu người khác ("điểm bạn khác", "con người khác"...)
        if (AiTextUtils.containsAny(effectiveNorm,
                "diem cua ban khac", "diem ban khac", "diem hoc sinh khac", "ho so ban khac",
                "hoc ba ban khac", "xem diem ca lop", "diem cua nguoi khac", "con nguoi khac")) {
            if (viewer == null) {
                return Optional.of(authRequiredForPersonal());
            }
            if (!access.schoolReader(viewer)) {
                recordDeniedAudit(viewer, "OTHER_PERSON_KEYWORD", null);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
        }

        // 2. Xử lý DỨT ĐIỂM tại Tầng 1 mọi câu hỏi chứa mã học sinh (DS-HS-*, HS*, "mã HS ..."),
        //    tham số studentId tường minh, hoặc họ tên học sinh kèm điểm/chuyên cần/hồ sơ -> KHÔNG BAO GIỜ lọt sang Tầng 2–3!
        Optional<AiService.Answer> explicitStudentAns = handleExplicitStudentTarget(rawQuestion, effectiveNorm, requestedStudentId, viewer);
        if (explicitStudentAns.isPresent()) {
            return explicitStudentAns;
        }

        // 3. Khách chưa đăng nhập hỏi dữ liệu cá nhân / nội bộ -> yêu cầu đăng nhập
        if (viewer == null) {
            if (mentionsPersonalTarget && !isPublicRegulationQuestion(effectiveNorm)) {
                return Optional.of(authRequiredForPersonal());
            }
            return Optional.empty();
        }

        // 4. Nếu câu hỏi rõ ràng là quy chế chung (ví dụ "Nghỉ học bao nhiêu buổi thì phải ở lại lớp?", "Điều kiện HSXS TT22?")
        //    thì nhường cho Tầng 2 (Quy chế có trích dẫn điều khoản).
        if (isPureRegulationQuestion(effectiveNorm)) {
            return Optional.empty();
        }

        boolean isBghOrGiaoVu = access.schoolReader(viewer);
        boolean isLibrarian = access.role(viewer, "thu_thu");
        boolean isTeacher = access.role(viewer, "teacher", "gv_bomon", "gv_chunhiem", "to_truong", "to_pho");
        boolean isStudent = access.role(viewer, "student");
        boolean isGuardian = access.role(viewer, "guardian");

        // --- Nhánh Thủ thư & BGH hỏi thống kê / quá hạn thư viện (tránh chiếm câu hỏi đơn nghỉ phép / công văn của BGH) ---
        boolean isLibraryOverviewPrompt = (isLibrarian && AiTextUtils.containsAny(effectiveNorm,
                "qua han", "cho duyet", "yeu cau muon", "thong ke thu vien", "tinh hinh thu vien", "kho sach", "the thu vien"))
                || (access.global(viewer, "principal") && AiTextUtils.containsAny(effectiveNorm,
                "yeu cau muon", "thong ke thu vien", "tinh hinh thu vien", "kho sach", "the thu vien",
                "sach qua han", "muon qua han", "sach muon qua han"));
        if (isLibraryOverviewPrompt) {
            return Optional.of(answerLibrarianOverview(viewer));
        }

        // --- Nhánh Giáo vụ / Ban Giám hiệu hỏi số liệu điều hành toàn trường ---
        if (isBghOrGiaoVu) {
            Optional<AiService.Answer> bghAns = tryAnswerRegistrarOrBgh(effectiveNorm, viewer);
            if (bghAns.isPresent()) {
                return bghAns;
            }
        }

        // --- Nhánh Giáo viên / GVCN / Tổ trưởng ---
        if (isTeacher) {
            Optional<AiService.Answer> teacherAns = tryAnswerTeacher(effectiveNorm, viewer);
            if (teacherAns.isPresent()) {
                return teacherAns;
            }
        }

        // --- Nhánh Học sinh & Phụ huynh (con đã xác minh) ---
        if (isStudent || isGuardian) {
            Optional<AiService.Answer> stuAns = tryAnswerStudentOrGuardian(effectiveNorm, requestedStudentId, viewer, isGuardian);
            if (stuAns.isPresent()) {
                return stuAns;
            }
        }

        // Tài khoản admin thuần kỹ thuật hỏi dữ liệu học tập cá nhân -> từ chối theo phân tách quyền
        if (access.role(viewer, "admin") && !isBghOrGiaoVu && !isTeacher && !isStudent && !isGuardian && mentionsPersonalTarget) {
            recordDeniedAudit(viewer, "ADMIN_TECH_SCOPE", null);
            return Optional.of(policyAnswer("FORBIDDEN_SCOPE", true,
                    "Tài khoản quản trị kỹ thuật không mặc định truy cập dữ liệu học tập/hồ sơ cá nhân. Trợ lý chỉ dùng dữ liệu bạn được phép xem.",
                    AiTextUtils.profileFor(viewer).suggestions()));
        }

        return Optional.empty();
    }

    /**
     * Bắt mọi câu hỏi chỉ đích danh học sinh (theo mã HS, studentId hoặc họ tên học sinh kèm thông tin học vụ)
     * và xử lý trọn vẹn ở Tầng 1 theo đúng quyền — TUYỆT ĐỐI KHÔNG trả Optional.empty() để lọt sang Gemini.
     */
    private Optional<AiService.Answer> handleExplicitStudentTarget(
            String rawQuestion, String norm, Long requestedStudentId, UserPrincipal viewer) {
        String extractedCode = AiTextUtils.extractStudentCode(rawQuestion);
        String extractedName = null;
        if (extractedCode == null && requestedStudentId == null && !isPublicRegulationQuestion(norm)) {
            Matcher nm = STUDENT_NAME_LOOKUP_PATTERN.matcher(norm);
            if (nm.find()) {
                extractedName = nm.group(3).trim();
            } else if (viewer != null && !access.role(viewer, "student")) {
                Matcher emMatcher = TEACHER_EM_NAME_PATTERN.matcher(norm);
                if (emMatcher.find()) {
                    extractedName = emMatcher.group(2).trim();
                }
            }
        }

        if (requestedStudentId == null && extractedCode == null && extractedName == null) {
            return Optional.empty();
        }

        if (viewer == null) {
            return Optional.of(authRequiredForPersonal());
        }

        AcademicYear curYear = years.findByIsCurrentTrue().orElse(null);
        Term curTerm = terms.findByIsCurrentTrue().orElse(null);

        Long targetStudentId = requestedStudentId;

        if (targetStudentId == null && extractedCode != null) {
            List<Long> foundIds = jdbc.queryForList(
                    "SELECT id FROM students WHERE upper(student_code) = ?", Long.class, extractedCode);
            if (foundIds.isEmpty()) {
                if (access.schoolReader(viewer)) {
                    return Optional.of(personalAnswer(
                            "Không tìm thấy hồ sơ học sinh mang mã **" + extractedCode + "** trong hệ thống.", null, viewer));
                }
                recordDeniedAudit(viewer, "UNKNOWN_STUDENT_CODE:" + extractedCode, null);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
            targetStudentId = foundIds.getFirst();
        }

        if (targetStudentId == null && extractedName != null) {
            final String needle = extractedName;
            List<Map<String, Object>> candidates = jdbc.queryForList("""
                    SELECT st.id, st.student_code, u.full_name
                    FROM students st JOIN users u ON u.id = st.id
                    ORDER BY st.id ASC
                    """);
            List<Map<String, Object>> matched = candidates.stream()
                    .filter(r -> (" " + AiTextUtils.normalizeAscii(String.valueOf(r.get("full_name"))) + " ")
                            .contains(" " + needle + " "))
                    .toList();
            List<Map<String, Object>> authorizedMatches = matched.stream()
                    .filter(r -> canViewerReadStudentInCurrentYear(viewer, ((Number) r.get("id")).longValue(), curYear))
                    .toList();
            if (authorizedMatches.isEmpty()) {
                if (access.schoolReader(viewer) && matched.isEmpty()) {
                    return Optional.of(personalAnswer(
                            "Không tìm thấy học sinh có họ tên phù hợp trong hệ thống. Bạn vui lòng nhập kèm mã học sinh để tra cứu chính xác.",
                            null, viewer));
                }
                recordDeniedAudit(viewer, "OTHER_STUDENT_NAME", null);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
            if (authorizedMatches.size() > 1) {
                String codes = authorizedMatches.stream()
                        .limit(5)
                        .map(r -> r.get("full_name") + " (" + r.get("student_code") + ")")
                        .collect(Collectors.joining(", "));
                return Optional.of(policyAnswer("CLARIFY", true,
                        "Có nhiều học sinh trùng tên trong phạm vi bạn được phân quyền: " + codes
                                + ". Vui lòng nêu rõ mã học sinh cần tra cứu.",
                        AiTextUtils.profileFor(viewer).suggestions()));
            }
            targetStudentId = ((Number) authorizedMatches.getFirst().get("id")).longValue();
        }

        // Kiểm tra phân quyền chặt chẽ trên targetStudentId
        if (access.role(viewer, "guardian") && !access.schoolReader(viewer)
                && !access.personalStudents(viewer).contains(targetStudentId)) {
            recordDeniedAudit(viewer, "UNVERIFIED_OR_OTHER_CHILD_ID", targetStudentId);
            return Optional.of(forbiddenScopeAnswer(viewer));
        }
        if (access.role(viewer, "student") && !access.schoolReader(viewer)
                && !Objects.equals(viewer.getId(), targetStudentId)) {
            recordDeniedAudit(viewer, "OTHER_STUDENT_TARGET", targetStudentId);
            return Optional.of(forbiddenScopeAnswer(viewer));
        }
        if (!canViewerReadStudentInCurrentYear(viewer, targetStudentId, curYear)) {
            recordDeniedAudit(viewer, "STUDENT_OUT_OF_SCOPE", targetStudentId);
            return Optional.of(forbiddenScopeAnswer(viewer));
        }

        // Nếu chính Học sinh hoặc Phụ huynh đã xác minh đang tra cứu chính mình / con mình -> chuyển qua nhánh HS/PH chuẩn
        if ((access.role(viewer, "student") && Objects.equals(viewer.getId(), targetStudentId))
                || (access.role(viewer, "guardian") && access.personalStudents(viewer).contains(targetStudentId))) {
            Optional<AiService.Answer> selfAns = tryAnswerStudentOrGuardian(
                    norm, targetStudentId, viewer, access.role(viewer, "guardian") && !Objects.equals(viewer.getId(), targetStudentId));
            if (selfAns.isPresent()) {
                return selfAns;
            }
        }

        // Nhánh Giáo viên (dạy lớp của học sinh trong năm hiện hành) hoặc BGH / Giáo vụ tra cứu học sinh cụ thể
        List<Map<String, Object>> stuRows = jdbc.queryForList("""
                SELECT st.student_code, u.full_name
                FROM students st JOIN users u ON u.id = st.id
                WHERE st.id = ?
                """, targetStudentId);
        if (stuRows.isEmpty()) {
            recordDeniedAudit(viewer, "MISSING_STUDENT_ROW", targetStudentId);
            return Optional.of(forbiddenScopeAnswer(viewer));
        }
        String stuLabel = stuRows.getFirst().get("full_name") + " (" + stuRows.getFirst().get("student_code") + ")";
        boolean isSchoolReader = access.schoolReader(viewer);

        Optional<Enrollment> curEnr = curYear == null ? Optional.empty()
                : enrollments.findByStudentIdAndAcademicYearId(targetStudentId, curYear.getId())
                .filter(e -> "STUDYING".equals(e.getStatus()));
        boolean isHomeroom = curEnr.isPresent() && access.homeroom(viewer, curEnr.get().getClassEntity().getId());

        if (AiTextUtils.containsAny(norm, "vang", "nghi hoc", "nghi bao nhieu", "nghi may buoi", "chuyen can", "diem danh")) {
            if (!isSchoolReader && !isHomeroom && !access.global(viewer, "giam_thi")) {
                recordDeniedAudit(viewer, "TEACHER_ATTENDANCE_OUT_OF_SCOPE", targetStudentId);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
            recordPersonalReadAudit(viewer, "STUDENT_ATTENDANCE", targetStudentId);
            return Optional.of(answerStudentAttendance(norm, targetStudentId, stuLabel, curYear, viewer));
        }

        if (AiTextUtils.containsAny(norm, "sach", "muon sach", "het han", "han tra", "the thu vien")) {
            if (!isSchoolReader && !access.role(viewer, "thu_thu")) {
                recordDeniedAudit(viewer, "TEACHER_LIBRARY_OUT_OF_SCOPE", targetStudentId);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
            recordPersonalReadAudit(viewer, "STUDENT_LIBRARY", targetStudentId);
            return Optional.of(answerStudentLibrary(targetStudentId, stuLabel, viewer));
        }

        if (AiTextUtils.containsAny(norm, "hoc ba", "nam truoc", "nam hoc truoc", "nam ngoai")) {
            if (!isSchoolReader && !isHomeroom) {
                recordDeniedAudit(viewer, "TEACHER_TRANSCRIPT_OUT_OF_SCOPE", targetStudentId);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
            recordPersonalReadAudit(viewer, "STUDENT_TRANSCRIPT", targetStudentId);
            return Optional.of(answerStudentTranscript(targetStudentId, stuLabel, viewer));
        }

        if (AiTextUtils.containsAny(norm, "thoi khoa bieu", "lich hoc", "hoc mon gi")) {
            if (!isSchoolReader && !isHomeroom) {
                recordDeniedAudit(viewer, "TEACHER_TIMETABLE_OUT_OF_SCOPE", targetStudentId);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
            recordPersonalReadAudit(viewer, "STUDENT_TIMETABLE", targetStudentId);
            return Optional.of(answerStudentTimetable(norm, targetStudentId, stuLabel, curTerm, viewer));
        }

        // Mặc định tra cứu điểm theo phạm vi môn được phân công dạy (hoặc toàn bộ các môn với GVCN / BGH / Giáo vụ)
        if (isSchoolReader || isHomeroom) {
            recordPersonalReadAudit(viewer, "STUDENT_GRADES", targetStudentId);
            return Optional.of(answerStudentGrades(norm, targetStudentId, stuLabel, curYear, viewer));
        }

        if (curEnr.isEmpty()) {
            recordDeniedAudit(viewer, "STUDENT_NOT_IN_CURRENT_YEAR", targetStudentId);
            return Optional.of(forbiddenScopeAnswer(viewer));
        }

        return Optional.of(answerSubjectTeacherStudentGrades(
                norm, targetStudentId, stuLabel, curEnr.get().getClassEntity().getId(),
                curEnr.get().getClassEntity().getName(), curYear, curTerm, viewer));
    }

    private AiService.Answer answerSubjectTeacherStudentGrades(
            String norm, Long studentId, String stuLabel, Long classId, String className,
            AcademicYear curYear, Term curTerm, UserPrincipal viewer) {
        List<Map<String, Object>> taughtSubjects = jdbc.queryForList("""
                SELECT DISTINCT a.subject_id, s.name AS subject_name
                FROM teaching_assignments a
                JOIN subjects s ON s.id = a.subject_id
                WHERE a.teacher_id = ? AND a.class_id = ? AND a.academic_year_id = ?
                  AND (? IS NULL OR a.term_id IS NULL OR a.term_id = ?)
                ORDER BY a.subject_id
                """, viewer.getId(), classId, curYear.getId(),
                curTerm == null ? null : curTerm.getId(), curTerm == null ? null : curTerm.getId());

        Set<String> allowedSubjectIds = taughtSubjects.stream()
                .map(m -> String.valueOf(m.get("subject_id")))
                .filter(id -> access.teaches(viewer, classId, id, curTerm == null ? null : curTerm.getId()))
                .collect(Collectors.toCollection(LinkedHashSet::new));

        if (allowedSubjectIds.isEmpty()) {
            recordDeniedAudit(viewer, "NO_SUBJECT_ASSIGNMENT_FOR_STUDENT", studentId);
            return forbiddenScopeAnswer(viewer);
        }

        String requestedSubject = AiTextUtils.resolveSubjectId(norm);
        if (requestedSubject != null && !allowedSubjectIds.contains(requestedSubject)) {
            recordDeniedAudit(viewer, "OTHER_SUBJECT_FORBIDDEN:" + requestedSubject, studentId);
            return forbiddenScopeAnswer(viewer);
        }

        recordPersonalReadAudit(viewer, "TEACHER_SCOPED_STUDENT_GRADES", studentId);
        TranscriptYearDto dto = tt22Grading.getStudentResults(studentId, curYear.getId(), viewer);
        String yearName = AiTextUtils.cleanAcademicDisplayName(dto.academicYearName());

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        sb.append("Điểm môn thầy/cô trực tiếp giảng dạy tại Lớp **").append(className)
                .append("** (năm học **").append(yearName).append("**) của học sinh **").append(stuLabel).append("**:\n");

        for (TranscriptSubjectDto sub : dto.subjects()) {
            if (!allowedSubjectIds.contains(sub.subjectId())) {
                continue;
            }
            if (requestedSubject != null && !requestedSubject.equals(sub.subjectId())) {
                continue;
            }
            SubjectTermEntryDto hk1 = sub.terms().stream().filter(t -> t.termNumber() == 1).findFirst().orElse(null);
            SubjectTermEntryDto hk2 = sub.terms().stream().filter(t -> t.termNumber() == 2).findFirst().orElse(null);
            String hk1Tx = hk1 == null || hk1.txScores().isEmpty() ? "—"
                    : hk1.txScores().stream().map(v -> v == null ? "—" : v.toPlainString()).collect(Collectors.joining(", "));
            String hk1Gk = hk1 == null || hk1.gkScore() == null ? "—" : hk1.gkScore().toPlainString();
            String hk1Avg = formatTermAvgOrComment(sub.evaluationMode(), hk1);
            String hk2Avg = formatTermAvgOrComment(sub.evaluationMode(), hk2);
            rows.add(List.of(sub.subjectName(), hk1Tx, hk1Gk, hk1Avg, hk2Avg));
            sb.append("• **").append(sub.subjectName()).append("**: TX HK1 [").append(hk1Tx)
                    .append("], GK HK1: **").append(hk1Gk).append("**, ĐTB HK1: **").append(hk1Avg).append("**\n");
        }

        var table = new AiService.StructuredData(
                "TABLE", "Điểm bộ môn được phân công — " + stuLabel + " (Lớp " + className + ")",
                List.of("Môn học", "ĐĐGtx (HK1)", "Giữa kỳ (HK1)", "ĐTB HK1", "ĐTB HK2"),
                rows, List.of());
        return personalAnswer(sb.toString().trim(), table, viewer);
    }

    private boolean canViewerReadStudentInCurrentYear(UserPrincipal viewer, Long studentId, AcademicYear curYear) {
        if (viewer == null || studentId == null) {
            return false;
        }
        if (access.schoolReader(viewer) || access.personalStudents(viewer).contains(studentId)) {
            return true;
        }
        Long yearId = curYear == null ? null : curYear.getId();
        Set<Long> visible = access.readableClasses(viewer, yearId);
        if (visible.isEmpty()) {
            return false;
        }
        return enrollments.findByStudentId(studentId).stream()
                .anyMatch(e -> "STUDYING".equals(e.getStatus())
                        && (yearId == null || yearId.equals(e.getAcademicYear().getId()))
                        && visible.contains(e.getClassEntity().getId()));
    }

    // --- 1A. Học sinh & Phụ huynh ---

    private Optional<AiService.Answer> tryAnswerStudentOrGuardian(
            String norm, Long requestedStudentId, UserPrincipal viewer, boolean isGuardian) {
        Long targetStudentId;
        if (access.role(viewer, "student") && !isGuardian) {
            targetStudentId = viewer.getId();
        } else {
            Set<Long> children = access.personalStudents(viewer);
            children.remove(viewer.getId());
            if (children.isEmpty()) {
                if (isPersonalOrSchoolLiveIntent(norm)) {
                    return Optional.of(policyAnswer("FORBIDDEN_SCOPE", true,
                            "Tài khoản phụ huynh của bạn hiện chưa có liên kết học sinh ở trạng thái Đã xác minh. Vui lòng liên hệ Giáo vụ nhà trường để xác minh liên kết trước khi tra cứu.",
                            AiTextUtils.profileFor(viewer).suggestions()));
                }
                return Optional.empty();
            }
            if (requestedStudentId != null && children.contains(requestedStudentId)) {
                targetStudentId = requestedStudentId;
            } else {
                targetStudentId = children.stream().sorted().findFirst().orElseThrow();
            }
        }

        Map<String, Object> stuInfo = jdbc.queryForMap("""
                SELECT st.student_code, u.full_name
                FROM students st JOIN users u ON u.id = st.id
                WHERE st.id = ?
                """, targetStudentId);
        String stuLabel = stuInfo.get("full_name") + " (" + stuInfo.get("student_code") + ")";

        AcademicYear curYear = years.findByIsCurrentTrue().orElse(null);
        Term curTerm = terms.findByIsCurrentTrue().orElse(null);

        // (1) Thời khóa biểu hôm nay / ngày mai / thứ / tuần
        if (AiTextUtils.containsAny(norm,
                "thoi khoa bieu", "lich hoc", "hom nay em hoc", "hom nay con", "hom nay hoc",
                "ngay mai hoc", "ngay mai em hoc", "hoc nhung mon gi", "hoc mon gi", "tiet hoc")) {
            recordPersonalReadAudit(viewer, "STUDENT_TIMETABLE", targetStudentId);
            return Optional.of(answerStudentTimetable(norm, targetStudentId, stuLabel, curTerm, viewer));
        }

        // (2) Học bạ / kết quả năm học trước (không chiếm câu hỏi chuyên cần / số buổi vắng năm học trước)
        if (AiTextUtils.containsAny(norm,
                "hoc ba", "nam truoc", "nam hoc truoc", "nam ngoai", "2025-2026", "2024-2025", "2025 2026", "2024 2025",
                "xep loai nam truoc", "danh hieu nam truoc")
                && !AiTextUtils.containsAny(norm,
                "vang", "nghi hoc", "nghi bao nhieu", "nghi may", "nghi buoi", "so buoi nghi", "buoi nghi",
                "chuyen can", "diem danh", "di tre")) {
            recordPersonalReadAudit(viewer, "STUDENT_TRANSCRIPT", targetStudentId);
            return Optional.of(answerStudentTranscript(targetStudentId, stuLabel, viewer));
        }

        // (3) Chuyên cần / Số buổi vắng / Điểm danh (đặt trước nhánh "diem" để "điểm danh" không bị bắt nhầm sang điểm số)
        if (AiTextUtils.containsAny(norm,
                "vang", "nghi hoc", "nghi bao nhieu", "nghi may", "nghi buoi", "so buoi nghi", "buoi nghi",
                "chuyen can", "diem danh", "di tre")) {
            recordPersonalReadAudit(viewer, "STUDENT_ATTENDANCE", targetStudentId);
            return Optional.of(answerStudentAttendance(norm, targetStudentId, stuLabel, curYear, viewer));
        }

        // (4) Điểm số & ĐTB các môn đã công bố
        if (AiTextUtils.containsAny(norm,
                "diem", "diem trung binh", "ket qua hoc tap", "bang diem", "hoc luc")
                || (AiTextUtils.containsAny(norm, "giua ki", "giua ky", "cuoi ki", "cuoi ky", "thuong xuyen")
                && AiTextUtils.resolveSubjectId(norm) != null
                && !AiTextUtils.containsAny(norm, "lich thi", "phong thi", "so bao danh", "the du thi"))) {
            recordPersonalReadAudit(viewer, "STUDENT_GRADES", targetStudentId);
            return Optional.of(answerStudentGrades(norm, targetStudentId, stuLabel, curYear, viewer));
        }

        // (5) Sách đang mượn / hạn trả / quá hạn thư viện
        if (AiTextUtils.containsAny(norm,
                "sach", "muon sach", "het han", "han tra", "qua han", "the thu vien")) {
            recordPersonalReadAudit(viewer, "STUDENT_LIBRARY", targetStudentId);
            return Optional.of(answerStudentLibrary(targetStudentId, stuLabel, viewer));
        }

        // (6) Khoản phải nộp / đã nộp (M9 — học phí công lập 0 đ theo NQ 217/2025/QH15)
        if (AiTextUtils.containsAny(norm,
                "khoan thu", "khoan nop", "phai nop", "da nop", "hoc phi", "cong no", "phieu thu", "mien giam", "bhyt")) {
            recordPersonalReadAudit(viewer, "STUDENT_FEES", targetStudentId);
            return Optional.of(answerStudentFees(targetStudentId, stuLabel, curYear, viewer));
        }

        // (7) Lịch họp phụ huynh của lớp (M12A)
        if (AiTextUtils.containsAny(norm,
                "hop phu huynh", "lich hop phu huynh", "lich hop ph", "hop ph", "hop cmhs", "giay moi hop")) {
            recordPersonalReadAudit(viewer, "STUDENT_PARENT_MEETINGS", targetStudentId);
            return Optional.of(answerStudentParentMeetings(targetStudentId, stuLabel, curYear, viewer));
        }

        // (8) Câu lạc bộ đang tham gia (M12B)
        if (AiTextUtils.containsAny(norm, "cau lac bo", "sinh hoat cau lac bo")) {
            recordPersonalReadAudit(viewer, "STUDENT_CLUBS", targetStudentId);
            return Optional.of(answerStudentClubs(targetStudentId, stuLabel, curYear, viewer));
        }

        // (9) Đăng ký thi tốt nghiệp THPT lớp 12 (M11) — đặt trước kỳ thi tập trung & đề ôn tập
        if (AiTextUtils.containsAny(norm,
                "thi tot nghiep", "dang ky tot nghiep", "dang ky thi tn", "thi tn", "xet tot nghiep",
                "mon tu chon tot nghiep", "tot nghiep thpt")) {
            recordPersonalReadAudit(viewer, "STUDENT_GRADUATION_EXAM", targetStudentId);
            return Optional.of(answerStudentGraduationExam(targetStudentId, stuLabel, curYear, viewer));
        }

        // (10) Kỳ thi tập trung / Số báo danh / Phòng thi (M8)
        if (AiTextUtils.containsAny(norm,
                "so bao danh", "phong thi", "lich thi tap trung", "lich thi cuoi ky", "lich thi giua ky",
                "lich thi", "the du thi", "thi giua ky", "thi cuoi ky")
                && !AiTextUtils.containsAny(norm, "trac nghiem", "truc tuyen", "ngan hang de")) {
            recordPersonalReadAudit(viewer, "STUDENT_CENTRALIZED_EXAMS", targetStudentId);
            return Optional.of(answerStudentCentralizedExam(targetStudentId, stuLabel, curTerm, viewer));
        }

        // (11) Đề ôn tập / bài kiểm tra trực tuyến được giao
        if (AiTextUtils.containsAny(norm,
                "de on tap", "bai tap", "de thi", "ngan hang de", "de duoc giao", "trac nghiem", "kiem tra truc tuyen")) {
            recordPersonalReadAudit(viewer, "STUDENT_EXAMS", targetStudentId);
            return Optional.of(answerStudentAssignedExams(targetStudentId, stuLabel, curYear, viewer));
        }

        return Optional.empty();
    }

    private AiService.Answer answerStudentTimetable(
            String norm, Long studentId, String stuLabel, Term curTerm, UserPrincipal viewer) {
        if (curTerm == null) {
            return personalAnswer("Hiện chưa có học kỳ đang hoạt động để tra cứu thời khóa biểu.", null, viewer);
        }
        String termLabel = AiTextUtils.cleanAcademicDisplayName(curTerm.getName());
        if (enrollments.findByStudentIdAndAcademicYearId(studentId, curTerm.getAcademicYear().getId()).isEmpty()) {
            return personalAnswer("Học sinh **" + stuLabel + "** hiện không có lớp đang theo học trong "
                    + termLabel + " (ví dụ đã tốt nghiệp khóa trước) nên không có thời khóa biểu hiện hành. "
                    + "Bạn có thể hỏi **\"Kết quả học bạ năm trước\"** để tra cứu bảng điểm đã hoàn thành.", null, viewer);
        }
        Long studentArg = access.role(viewer, "guardian") ? studentId : null;
        MyTimetableDto tkb = timetableService.getMyTimetable(curTerm.getId(), studentArg, viewer);
        if (tkb.version() == null || tkb.entries().isEmpty()) {
            return personalAnswer("Thời khóa biểu chính thức của **" + stuLabel + "** trong " + termLabel
                    + " hiện chưa được công bố.", null, viewer);
        }

        Map<String, String> periodTimeMap = new HashMap<>();
        for (PeriodDto p : tkb.periods()) {
            periodTimeMap.put(p.session() + ":" + p.periodNo(), p.startTime() + " - " + p.endTime());
        }

        List<EntryDto> sortedEntries = tkb.entries().stream().sorted(TIMETABLE_ENTRY_ORDER).toList();
        LocalDate today = LocalDate.now(SCHOOL_ZONE);
        Integer targetDay = AiTextUtils.resolveTargetDayOfWeek(norm, today);
        String className = sortedEntries.getFirst().className();

        List<EntryDto> filtered = sortedEntries;
        String titleLabel = "Thời khóa biểu cả tuần — Lớp " + className;
        String introNote = "";

        if (targetDay != null) {
            if (targetDay == 7) {
                introNote = "Chủ Nhật không có tiết học chính khóa. Dưới đây là lịch học **Thứ Hai** đầu tuần của lớp **" + className + "**:\n";
                filtered = sortedEntries.stream().filter(e -> e.dayOfWeek() == 1).toList();
                titleLabel = "Thời khóa biểu Thứ Hai — Lớp " + className;
            } else {
                int d = targetDay;
                filtered = sortedEntries.stream().filter(e -> e.dayOfWeek() == d).toList();
                titleLabel = "Thời khóa biểu " + AiTextUtils.vietnameseDayLabel(d) + " — Lớp " + className;
                if (filtered.isEmpty()) {
                    String dateStr = AiTextUtils.containsAny(norm, "hom nay")
                            ? (" (" + AiTextUtils.vietnameseDayLabel(d) + " " + AiTextUtils.formatVnDate(today) + ")")
                            : (" (" + AiTextUtils.vietnameseDayLabel(d) + ")");
                    return personalAnswer("Hôm nay" + dateStr + " lớp **" + className + "** của **" + stuLabel
                            + "** không có tiết học chính khóa trong thời khóa biểu đã công bố (tổng cả tuần: **"
                            + sortedEntries.size() + " tiết**).", null, viewer);
                }
            }
        }

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder(introNote);
        sb.append("**").append(titleLabel).append("** của **").append(stuLabel)
                .append("** (gồm **").append(filtered.size()).append("** tiết):\n");

        for (EntryDto e : filtered) {
            String dayStr = AiTextUtils.vietnameseDayLabel(e.dayOfWeek());
            String sessStr = "AFTERNOON".equals(e.session()) ? "Chiều" : "Sáng";
            String timeStr = periodTimeMap.getOrDefault(e.session() + ":" + e.periodNo(), "");
            String subjLabel = "SALUTE".equals(e.kind()) ? "Chào cờ"
                    : ("HOMEROOM".equals(e.kind()) ? "Sinh hoạt lớp" : e.subjectName());
            String teacherStr = e.teacherName() == null ? "—" : e.teacherName();
            String roomStr = e.roomName() == null ? "—" : e.roomName();

            rows.add(List.of(dayStr, sessStr, "Tiết " + e.periodNo(), timeStr, subjLabel, teacherStr, roomStr));
            if (rows.size() <= 8) {
                sb.append("• ").append(targetDay == null ? dayStr + " - " : "")
                        .append(sessStr).append(" Tiết ").append(e.periodNo())
                        .append(" (").append(timeStr).append("): **").append(subjLabel).append("**")
                        .append(e.teacherName() != null ? " — GV " + e.teacherName() : "")
                        .append(e.roomName() != null ? " (" + e.roomName() + ")" : "")
                        .append("\n");
            }
        }
        if (rows.size() > 8) {
            sb.append("• ... và ").append(rows.size() - 8).append(" tiết khác trong bảng chi tiết bên dưới.");
        }

        var table = new AiService.StructuredData(
                "TABLE", titleLabel,
                List.of("Thứ", "Buổi", "Tiết", "Khung giờ", "Môn học", "Giáo viên", "Phòng"),
                rows, List.of());
        return personalAnswer(sb.toString().trim(), table, viewer);
    }

    private AiService.Answer answerStudentGrades(
            String norm, Long studentId, String stuLabel, AcademicYear curYear, UserPrincipal viewer) {
        if (curYear == null) {
            return personalAnswer("Hiện chưa có năm học hiện hành để tra cứu điểm.", null, viewer);
        }
        if (enrollments.findByStudentIdAndAcademicYearId(studentId, curYear.getId()).isEmpty()) {
            return answerStudentTranscript(studentId, stuLabel, viewer);
        }
        boolean asksAllSubjects = AiTextUtils.containsAny(norm, "cac mon", "tat ca cac mon", "toan bo cac mon");
        String mentionedSubjId = AiTextUtils.resolveSubjectId(norm);
        String filterSubjId = asksAllSubjects ? null : mentionedSubjId;

        TranscriptYearDto curDto = tt22Grading.getStudentResults(studentId, curYear.getId(), viewer);
        String yearLabel = AiTextUtils.cleanAcademicDisplayName(curDto.academicYearName());

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        sb.append("Kết quả điểm đã công bố năm học **").append(yearLabel)
                .append("** (Lớp **").append(curDto.className()).append("**) của **").append(stuLabel).append("**:\n");

        int shownCount = 0;
        for (TranscriptSubjectDto sub : curDto.subjects()) {
            if (filterSubjId != null && !filterSubjId.equals(sub.subjectId())) {
                continue;
            }
            SubjectTermEntryDto hk1 = sub.terms().stream().filter(t -> t.termNumber() == 1).findFirst().orElse(null);
            SubjectTermEntryDto hk2 = sub.terms().stream().filter(t -> t.termNumber() == 2).findFirst().orElse(null);

            String hk1Tx = hk1 == null || hk1.txScores().isEmpty() ? "—"
                    : hk1.txScores().stream().map(v -> v == null ? "—" : v.toPlainString()).collect(Collectors.joining(", "));
            String hk1Gk = hk1 == null || hk1.gkScore() == null ? "—" : hk1.gkScore().toPlainString();
            String hk1Ck = hk1 == null || hk1.ckScore() == null ? "—" : hk1.ckScore().toPlainString();
            String hk1Avg = formatTermAvgOrComment(sub.evaluationMode(), hk1);
            String hk2Avg = formatTermAvgOrComment(sub.evaluationMode(), hk2);
            String yrAvg = sub.year() == null ? "—"
                    : ("COMMENT".equals(sub.evaluationMode())
                    ? labelComment(sub.year().commentValue())
                    : (sub.year().average() == null ? "—" : sub.year().average().toPlainString()));

            boolean hasAnyPublished = !hk1Tx.equals("—") || !hk1Gk.equals("—") || !hk1Ck.equals("—")
                    || !hk1Avg.equals("Chưa công bố") || !hk2Avg.equals("Chưa công bố");
            boolean explicitlyNamed = mentionedSubjId != null && mentionedSubjId.equals(sub.subjectId());
            if (filterSubjId != null || explicitlyNamed || hasAnyPublished) {
                rows.add(List.of(sub.subjectName(), hk1Tx, hk1Gk, hk1Ck, hk1Avg, hk2Avg, yrAvg));
                shownCount++;
                if (shownCount <= 6) {
                    sb.append("• **").append(sub.subjectName()).append("**: TX HK1 [").append(hk1Tx)
                            .append("], GK HK1: **").append(hk1Gk)
                            .append("**, CK HK1: **").append(hk1Ck)
                            .append("**, ĐTB HK1: **").append(hk1Avg).append("**\n");
                }
            }
        }

        if (rows.isEmpty()) {
            sb.append("Hiện tại các cột điểm bộ môn trong học kỳ này đang được giáo viên cập nhật và chưa công bố. ")
                    .append("Bạn có thể hỏi **\"Kết quả học bạ năm trước\"** để xem điểm tổng kết các năm học đã hoàn thành.");
            return personalAnswer(sb.toString(), null, viewer);
        }

        var table = new AiService.StructuredData(
                "TABLE", "Điểm các môn đã công bố — " + curDto.className() + " (" + yearLabel + ")",
                List.of("Môn học", "ĐĐGtx (HK1)", "Giữa kỳ (HK1)", "Cuối kỳ (HK1)", "ĐTB HK1", "ĐTB HK2", "Cả năm"),
                rows, List.of());
        return personalAnswer(sb.toString().trim(), table, viewer);
    }

    private AiService.Answer answerStudentTranscript(Long studentId, String stuLabel, UserPrincipal viewer) {
        TranscriptDto transcript = tt22Grading.getTranscript(studentId, null, viewer);
        List<TranscriptYearDto> completed = transcript.years().stream()
                .filter(y -> y.annual() != null && y.annual().learningResult() != null)
                .toList();
        if (completed.isEmpty()) {
            return personalAnswer("Học sinh **" + stuLabel + "** hiện đang học năm đầu cấp nên chưa có học bạ tổng kết năm học trước.", null, viewer);
        }
        TranscriptYearDto latest = completed.getLast();
        AnnualSummaryDto an = latest.annual();
        String yearLabel = AiTextUtils.cleanAcademicDisplayName(latest.academicYearName());

        StringBuilder sb = new StringBuilder();
        sb.append("Tổng kết Học bạ năm học **").append(yearLabel)
                .append("** (Lớp **").append(latest.className()).append("**) của **").append(stuLabel).append("**:\n")
                .append("• Mức học tập cả năm: **").append(labelLevel(an.learningResult())).append("**\n")
                .append("• Mức rèn luyện cả năm: **").append(labelLevel(an.conductResult())).append("**\n")
                .append("• Danh hiệu: **").append(labelAward(an.title())).append("**\n")
                .append("• Kết quả xét lên lớp: **").append(labelPromotion(an.promotionStatus())).append("**\n")
                .append("• Trạng thái ký duyệt học bạ: **").append(latest.signoff() != null && "SIGNED".equals(latest.signoff().status()) ? "Đã ký duyệt" : "Chưa ký").append("**");

        List<List<String>> rows = new ArrayList<>();
        for (TranscriptSubjectDto sub : latest.subjects()) {
            String hk1 = sub.terms().stream().filter(t -> t.termNumber() == 1).findFirst()
                    .map(t -> formatTermAvgOrComment(sub.evaluationMode(), t)).orElse("—");
            String hk2 = sub.terms().stream().filter(t -> t.termNumber() == 2).findFirst()
                    .map(t -> formatTermAvgOrComment(sub.evaluationMode(), t)).orElse("—");
            String yr = sub.year() == null ? "—" : ("COMMENT".equals(sub.evaluationMode())
                    ? labelComment(sub.year().commentValue())
                    : (sub.year().average() == null ? "—" : sub.year().average().toPlainString()));
            rows.add(List.of(sub.subjectName(), hk1, hk2, yr));
        }

        var table = new AiService.StructuredData(
                "TABLE", "Bảng điểm Học bạ năm học " + yearLabel + " (Lớp " + latest.className() + ")",
                List.of("Môn học", "HK1", "HK2", "Cả năm"),
                rows, List.of());
        return personalAnswer(sb.toString(), table, viewer);
    }

    private Map<String, Object> queryDayAbsenceCounts(Long yearId, Long studentId) {
        return jdbc.queryForMap("""
                SELECT count(*) FILTER (WHERE d.day_status = 'EXCUSED_ABSENCE') AS excused,
                       count(*) FILTER (WHERE d.day_status = 'UNEXCUSED_ABSENCE') AS unexcused
                FROM (
                    SELECT s.session_date,
                           CASE WHEN bool_or(r.status = 'UNEXCUSED_ABSENCE') THEN 'UNEXCUSED_ABSENCE'
                                ELSE 'EXCUSED_ABSENCE' END AS day_status
                    FROM attendance_records r
                    JOIN attendance_sessions s ON s.id = r.session_id
                    JOIN classes c ON c.id = s.class_id
                    WHERE c.academic_year_id = ? AND r.student_id = ?
                      AND r.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE')
                    GROUP BY s.session_date
                ) d
                """, yearId, studentId);
    }

    private AiService.Answer answerStudentAttendance(String norm, Long studentId, String stuLabel, AcademicYear curYear, UserPrincipal viewer) {
        if (curYear == null) {
            return personalAnswer("Hiện chưa có năm học hiện hành để tra cứu chuyên cần.", null, viewer);
        }

        // Nếu người dùng hỏi đích danh chuyên cần / số buổi vắng của năm học trước (hoặc 2025-2026 / 2024-2025)
        if (AiTextUtils.containsAny(norm,
                "nam truoc", "nam hoc truoc", "nam ngoai", "2025-2026", "2024-2025", "2025 2026", "2024 2025")) {
            List<Map<String, Object>> priorEnrollments = jdbc.queryForList("""
                    SELECT ay.id AS year_id, ay.name AS year_name, c.name AS class_name,
                           extract(year FROM ay.start_date)::int AS start_year
                    FROM enrollments e
                    JOIN classes c ON c.id = e.class_id
                    JOIN academic_years ay ON ay.id = e.academic_year_id
                    WHERE e.student_id = ? AND ay.id <> ?
                    ORDER BY ay.start_date DESC
                    """, studentId, curYear.getId());
            if (priorEnrollments.isEmpty()) {
                String curYearLabel = AiTextUtils.cleanAcademicDisplayName(curYear.getName());
                return personalAnswer("Học sinh **" + stuLabel
                        + "** chưa có dữ liệu theo học tại trường trong năm học trước (ví dụ mới nhập học khối 10 trong năm học **"
                        + curYearLabel + "**).", null, viewer);
            }
            Map<String, Object> chosen = priorEnrollments.getFirst();
            if (AiTextUtils.containsAny(norm, "2024-2025", "2024 2025")) {
                chosen = priorEnrollments.stream()
                        .filter(m -> ((Number) m.get("start_year")).intValue() == 2024)
                        .findFirst().orElse(chosen);
            } else if (AiTextUtils.containsAny(norm, "2025-2026", "2025 2026")) {
                chosen = priorEnrollments.stream()
                        .filter(m -> ((Number) m.get("start_year")).intValue() == 2025)
                        .findFirst().orElse(chosen);
            }
            Long priorYearId = ((Number) chosen.get("year_id")).longValue();
            String priorYearLabel = AiTextUtils.cleanAcademicDisplayName(String.valueOf(chosen.get("year_name")));
            String priorClassName = String.valueOf(chosen.get("class_name"));

            Map<String, Object> priorDayCounts = queryDayAbsenceCounts(priorYearId, studentId);
            int pExc = ((Number) priorDayCounts.get("excused")).intValue();
            int pUnexc = ((Number) priorDayCounts.get("unexcused")).intValue();

            // Đối chiếu student_year_results (tổng kết năm học trước) nếu có
            List<Map<String, Object>> yrRes = jdbc.queryForList("""
                    SELECT excused_absences, unexcused_absences
                    FROM student_year_results
                    WHERE student_id = ? AND academic_year_id = ?
                    LIMIT 1
                    """, studentId, priorYearId);
            if (!yrRes.isEmpty()) {
                int yrExc = yrRes.getFirst().get("excused_absences") == null ? 0 : ((Number) yrRes.getFirst().get("excused_absences")).intValue();
                int yrUnexc = yrRes.getFirst().get("unexcused_absences") == null ? 0 : ((Number) yrRes.getFirst().get("unexcused_absences")).intValue();
                pExc = Math.max(pExc, yrExc);
                pUnexc = Math.max(pUnexc, yrUnexc);
            }
            int pTotal = pExc + pUnexc;

            Map<String, Object> priorSess = jdbc.queryForMap("""
                    SELECT count(*) AS total_sessions,
                           count(*) FILTER (WHERE r.status = 'LATE') AS late_sessions
                    FROM attendance_records r
                    JOIN attendance_sessions s ON s.id = r.session_id
                    JOIN classes c ON c.id = s.class_id
                    WHERE c.academic_year_id = ? AND r.student_id = ?
                    """, priorYearId, studentId);
            int pLate = ((Number) priorSess.get("late_sessions")).intValue();

            List<List<String>> priorRows = jdbc.query("""
                    SELECT c.name AS class_name, s.session_date, s.session_type, r.status, COALESCE(r.reason, '')
                    FROM attendance_records r
                    JOIN attendance_sessions s ON s.id = r.session_id
                    JOIN classes c ON c.id = s.class_id
                    WHERE c.academic_year_id = ? AND r.student_id = ?
                      AND r.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE', 'LATE')
                    ORDER BY s.session_date DESC, s.id DESC
                    LIMIT 10
                    """, (rs, i) -> List.of(
                    AiTextUtils.formatVnDate(rs.getDate(2).toLocalDate()),
                    "AFTERNOON".equals(rs.getString(3)) ? "Chiều" : "Sáng",
                    rs.getString(1),
                    labelAttendanceStatus(rs.getString(4)),
                    rs.getString(5).isBlank() ? "—" : rs.getString(5)), priorYearId, studentId);

            StringBuilder psb = new StringBuilder();
            psb.append("Tình hình chuyên cần năm học trước **").append(priorYearLabel)
                    .append("** (Lớp **").append(priorClassName).append("**) của **").append(stuLabel).append("**:\n")
                    .append("• Tổng số buổi nghỉ học (theo Điều 12 Thông tư 22): **").append(pTotal)
                    .append(" buổi** (Nghỉ có phép: **").append(pExc)
                    .append(" buổi**, Nghỉ không phép: **").append(pUnexc).append(" buổi**)\n")
                    .append("• Số buổi đi học trễ: **").append(pLate).append(" buổi**\n")
                    .append("• So với ngưỡng xét lên lớp Thông tư 22 (tối đa 45 buổi/năm học): **")
                    .append(pTotal <= 45 ? "Đảm bảo chuyên cần" : "Vượt ngưỡng 45 buổi").append("**.");

            AiService.StructuredData pData = priorRows.isEmpty()
                    ? new AiService.StructuredData("METRICS", "Chuyên cần năm học " + priorYearLabel, List.of(), List.of(), List.of(
                            new AiService.MetricItem("Tổng buổi nghỉ", pTotal + " buổi", null),
                            new AiService.MetricItem("Nghỉ có phép", pExc + " buổi", null),
                            new AiService.MetricItem("Nghỉ không phép", pUnexc + " buổi", null),
                            new AiService.MetricItem("Đi trễ", pLate + " buổi", null)))
                    : new AiService.StructuredData("TABLE", "Chi tiết buổi vắng / đi trễ năm học " + priorYearLabel,
                            List.of("Ngày", "Buổi", "Lớp", "Trạng thái", "Ghi chú"), priorRows, List.of());
            return personalAnswer(psb.toString(), pData, viewer);
        }

        String curYearLabel = AiTextUtils.cleanAcademicDisplayName(curYear.getName());

        Map<String, Object> dayCounts = queryDayAbsenceCounts(curYear.getId(), studentId);
        int excDays = ((Number) dayCounts.get("excused")).intValue();
        int unexcDays = ((Number) dayCounts.get("unexcused")).intValue();
        int totalAbsDays = excDays + unexcDays;

        Map<String, Object> curSessions = jdbc.queryForMap("""
                SELECT count(*) AS total_sessions,
                       count(*) FILTER (WHERE r.status = 'PRESENT') AS present_sessions,
                       count(*) FILTER (WHERE r.status = 'EXCUSED_ABSENCE') AS excused_sessions,
                       count(*) FILTER (WHERE r.status = 'UNEXCUSED_ABSENCE') AS unexcused_sessions,
                       count(*) FILTER (WHERE r.status = 'LATE') AS late_sessions
                FROM attendance_records r
                JOIN attendance_sessions s ON s.id = r.session_id
                JOIN classes c ON c.id = s.class_id
                WHERE c.academic_year_id = ? AND r.student_id = ?
                """, curYear.getId(), studentId);
        int curTotalSess = ((Number) curSessions.get("total_sessions")).intValue();
        int curPresSess = ((Number) curSessions.get("present_sessions")).intValue();
        int lateSessions = ((Number) curSessions.get("late_sessions")).intValue();

        // Kiểm tra đơn xin phép trong năm hiện hành (đối chiếu với trang Chuyên cần / Đơn phép của HS & PH)
        List<Map<String, Object>> pendingLeaves = jdbc.queryForList("""
                SELECT lr.from_date, lr.to_date, lr.request_type
                FROM leave_requests lr
                JOIN classes c ON c.id = lr.class_id
                WHERE c.academic_year_id = ? AND lr.student_id = ? AND lr.status = 'PENDING'
                ORDER BY lr.from_date DESC, lr.id DESC
                """, curYear.getId(), studentId);

        // Kiểm tra lịch sử các bản ghi vắng / đi trễ của các năm học trước (vì trang Chuyên cần hiển thị toàn bộ attendance_records nếu không lọc ngày)
        List<Map<String, Object>> priorRecords = jdbc.queryForList("""
                SELECT ay.name AS year_name, c.name AS class_name, s.session_date, s.session_type, r.status, COALESCE(r.reason, '') AS reason
                FROM attendance_records r
                JOIN attendance_sessions s ON s.id = r.session_id
                JOIN classes c ON c.id = s.class_id
                JOIN academic_years ay ON ay.id = c.academic_year_id
                WHERE c.academic_year_id <> ? AND r.student_id = ?
                  AND r.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE', 'LATE')
                ORDER BY s.session_date DESC, s.id DESC
                """, curYear.getId(), studentId);

        List<List<String>> recentRows = new ArrayList<>(jdbc.query("""
                SELECT c.name AS class_name, s.session_date, s.session_type, r.status, COALESCE(r.reason, '')
                FROM attendance_records r
                JOIN attendance_sessions s ON s.id = r.session_id
                JOIN classes c ON c.id = s.class_id
                WHERE c.academic_year_id = ? AND r.student_id = ?
                  AND r.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE', 'LATE')
                ORDER BY s.session_date DESC, s.id DESC
                LIMIT 8
                """, (rs, i) -> List.of(
                AiTextUtils.formatVnDate(rs.getDate(2).toLocalDate()),
                "AFTERNOON".equals(rs.getString(3)) ? "Chiều" : "Sáng",
                rs.getString(1),
                labelAttendanceStatus(rs.getString(4)),
                rs.getString(5).isBlank() ? "—" : rs.getString(5)), curYear.getId(), studentId));

        StringBuilder sb = new StringBuilder();
        sb.append("Tình hình chuyên cần năm học **").append(curYearLabel).append("** của **").append(stuLabel).append("**:\n")
                .append("• Số buổi nghỉ học trong năm học hiện tại (tính theo Điều 12 Thông tư 22): **")
                .append(totalAbsDays).append(" buổi** (Nghỉ có phép: **").append(excDays)
                .append("**, Nghỉ không phép: **").append(unexcDays)
                .append("**; đã ghi nhận có mặt **").append(curPresSess).append("/").append(curTotalSess).append(" buổi điểm danh**)\n")
                .append("• Số buổi đi học trễ: **").append(lateSessions).append(" buổi**\n");

        if (!pendingLeaves.isEmpty()) {
            String firstLeaveDate = AiTextUtils.formatVnDateObj(pendingLeaves.getFirst().get("from_date"));
            sb.append("• Đơn xin phép chờ duyệt: **").append(pendingLeaves.size())
                    .append(" đơn đang chờ giáo viên duyệt** (gần nhất ngày **").append(firstLeaveDate).append("**)\n");
        }

        if (!priorRecords.isEmpty()) {
            long priorExc = priorRecords.stream().filter(m -> "EXCUSED_ABSENCE".equals(m.get("status"))).count();
            long priorUnexc = priorRecords.stream().filter(m -> "UNEXCUSED_ABSENCE".equals(m.get("status"))).count();
            long priorLate = priorRecords.stream().filter(m -> "LATE".equals(m.get("status"))).count();
            Map<String, Object> latestPrior = priorRecords.getFirst();
            String pyLabel = AiTextUtils.cleanAcademicDisplayName(String.valueOf(latestPrior.get("year_name")));
            String pDate = AiTextUtils.formatVnDateObj(latestPrior.get("session_date"));
            sb.append("• Đối chiếu toàn bộ lịch sử trên trang Chuyên cần (năm học trước **").append(pyLabel)
                    .append("**, Lớp **").append(latestPrior.get("class_name")).append("**): ghi nhận **")
                    .append(priorExc).append(" buổi vắng có phép**, **").append(priorUnexc)
                    .append(" buổi vắng không phép**, **").append(priorLate)
                    .append(" buổi đi trễ** (gần nhất ngày **").append(pDate).append("** — ")
                    .append(labelAttendanceStatus(String.valueOf(latestPrior.get("status")))).append(")\n");

            if (recentRows.isEmpty()) {
                for (int i = 0; i < Math.min(5, priorRecords.size()); i++) {
                    Map<String, Object> pr = priorRecords.get(i);
                    String rsn = String.valueOf(pr.get("reason"));
                    recentRows.add(List.of(
                            AiTextUtils.formatVnDateObj(pr.get("session_date")),
                            "AFTERNOON".equals(pr.get("session_type")) ? "Chiều" : "Sáng",
                            pr.get("class_name") + " (" + AiTextUtils.cleanAcademicDisplayName(String.valueOf(pr.get("year_name"))) + ")",
                            labelAttendanceStatus(String.valueOf(pr.get("status"))),
                            rsn.isBlank() ? "—" : rsn));
                }
            }
        }

        sb.append("• Ngưỡng tối đa được xét lên lớp theo Thông tư 22: **không quá 45 buổi nghỉ/năm học** (còn cách ngưỡng ")
                .append(Math.max(0, 45 - totalAbsDays)).append(" buổi).");

        AiService.StructuredData data = recentRows.isEmpty()
                ? new AiService.StructuredData("METRICS", "Tổng hợp chuyên cần (" + curYearLabel + ")", List.of(), List.of(), List.of(
                        new AiService.MetricItem("Tổng buổi nghỉ", totalAbsDays + " buổi", null),
                        new AiService.MetricItem("Nghỉ có phép", excDays + " buổi", null),
                        new AiService.MetricItem("Nghỉ không phép", unexcDays + " buổi", null),
                        new AiService.MetricItem("Đi trễ", lateSessions + " buổi", null)))
                : new AiService.StructuredData("TABLE", "Các buổi vắng / đi trễ ghi nhận trên hệ thống",
                        List.of("Ngày", "Buổi", "Lớp", "Trạng thái", "Ghi chú"), recentRows, List.of());
        return personalAnswer(sb.toString(), data, viewer);
    }

    private AiService.Answer answerStudentLibrary(Long studentId, String stuLabel, UserPrincipal viewer) {
        List<Map<String, Object>> cards = jdbc.queryForList(
                "SELECT card_no, status, (expires_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS exp_date FROM library_cards WHERE user_id = ? AND status <> 'REPLACED' ORDER BY id DESC LIMIT 1",
                studentId);
        String cardLine;
        if (cards.isEmpty()) {
            cardLine = "Chưa cấp thẻ thư viện sách giấy";
        } else {
            String cardNo = String.valueOf(cards.getFirst().get("card_no"));
            String rawSt = String.valueOf(cards.getFirst().get("status"));
            String expStr = AiTextUtils.formatVnDateObj(cards.getFirst().get("exp_date"));
            cardLine = "Mã thẻ **" + cardNo + "** — " + formatLibraryCardStatus(rawSt, expStr);
        }

        List<Map<String, Object>> activeLoans = jdbc.queryForList("""
                SELECT bt.title, bc.barcode,
                       (l.borrowed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS borrowed_date,
                       (l.due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS due_date,
                       GREATEST(l.late_days, ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - (l.due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)) AS eff_late,
                       CASE WHEN l.status = 'OVERDUE' OR l.due_at < CURRENT_TIMESTAMP THEN 'OVERDUE' ELSE 'BORROWED' END AS eff_status
                FROM loans l
                JOIN library_cards c ON c.id = l.card_id
                JOIN book_copies bc ON bc.id = l.copy_id
                JOIN book_titles bt ON bt.id = bc.title_id
                WHERE c.user_id = ? AND l.status IN ('BORROWED', 'OVERDUE')
                ORDER BY l.due_at ASC
                """, studentId);

        List<Map<String, Object>> digitalLoans = jdbc.queryForList("""
                SELECT b.title,
                       (dl.borrowed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS borrowed_date,
                       (dl.due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS due_date
                FROM lib_digital_loans dl
                JOIN lib_books b ON b.id = dl.book_id
                WHERE dl.user_id = ? AND dl.status = 'BORROWED'
                ORDER BY dl.due_at ASC
                """, studentId);

        long overdueCnt = activeLoans.stream().filter(r -> "OVERDUE".equals(r.get("eff_status"))).count();
        StringBuilder sb = new StringBuilder();
        sb.append("Thông tin mượn sách thư viện của **").append(stuLabel).append("** (").append(cardLine).append("):\n")
                .append("• Sách giấy đang giữ: **").append(activeLoans.size()).append(" cuốn** (Quá hạn: **").append(overdueCnt).append(" cuốn**)\n")
                .append("• Sách điện tử đang mượn: **").append(digitalLoans.size()).append(" cuốn**\n");

        List<List<String>> rows = new ArrayList<>();
        for (Map<String, Object> l : activeLoans) {
            boolean ov = "OVERDUE".equals(l.get("eff_status"));
            int late = Math.max(0, ((Number) l.get("eff_late")).intValue());
            String stLabel = ov ? ("Quá hạn " + late + " ngày") : "Đang mượn";
            String bDate = AiTextUtils.formatVnDateObj(l.get("borrowed_date"));
            String dDate = AiTextUtils.formatVnDateObj(l.get("due_date"));
            rows.add(List.of("Sách giấy", String.valueOf(l.get("title")), String.valueOf(l.get("barcode")),
                    bDate, dDate, stLabel));
            sb.append("• **").append(l.get("title")).append("** (`").append(l.get("barcode"))
                    .append("`) — hạn trả ngày **").append(dDate).append("** (").append(stLabel).append(")\n");
        }
        for (Map<String, Object> dl : digitalLoans) {
            rows.add(List.of("Sách số", String.valueOf(dl.get("title")), "Trực tuyến",
                    AiTextUtils.formatVnDateObj(dl.get("borrowed_date")),
                    AiTextUtils.formatVnDateObj(dl.get("due_date")), "Đang đọc"));
        }

        AiService.StructuredData table = rows.isEmpty() ? null : new AiService.StructuredData(
                "TABLE", "Danh sách sách đang mượn — " + stuLabel,
                List.of("Loại", "Tên sách", "Mã vạch", "Ngày mượn", "Hạn trả", "Trạng thái"),
                rows, List.of());
        return personalAnswer(sb.toString().trim(), table, viewer);
    }

    private AiService.Answer answerStudentAssignedExams(Long studentId, String stuLabel, AcademicYear curYear, UserPrincipal viewer) {
        if (curYear == null) {
            return personalAnswer("Hiện chưa có năm học hiện hành để tra cứu đề ôn tập.", null, viewer);
        }
        Optional<Enrollment> enr = enrollments.findByStudentIdAndAcademicYearId(studentId, curYear.getId());
        if (enr.isEmpty()) {
            return personalAnswer("Không tìm thấy lớp học hiện tại để tra cứu đề ôn tập.", null, viewer);
        }
        long classId = enr.get().getClassEntity().getId();
        String className = enr.get().getClassEntity().getName();

        List<Map<String, Object>> exams = jdbc.queryForList("""
                SELECT e.title, s.name AS subject_name, e.duration_min,
                       (a.open_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS open_date,
                       (a.close_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS close_date,
                       a.max_attempts,
                       (SELECT count(*) FROM qb_attempts att WHERE att.exam_id = e.id AND att.student_id = ?) AS used_attempts,
                       (SELECT max(att.final_score) FROM qb_attempts att WHERE att.exam_id = e.id AND att.student_id = ? AND att.final_score IS NOT NULL) AS best_score
                FROM qb_exam_assignments a
                JOIN qb_exams e ON e.id = a.exam_id
                JOIN subjects s ON s.id = e.subject_id
                WHERE a.class_id = ? AND e.deleted_at IS NULL
                ORDER BY a.close_at DESC, a.id DESC
                LIMIT 15
                """, studentId, studentId, classId);

        if (exams.isEmpty()) {
            return personalAnswer("Lớp **" + className + "** của **" + stuLabel + "** hiện chưa có đề ôn tập trực tuyến nào được giao.", null, viewer);
        }

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder("Danh sách **").append(exams.size())
                .append(" đề ôn tập / kiểm tra trực tuyến** giao cho lớp **").append(className).append("** của **").append(stuLabel).append("**:\n");
        for (Map<String, Object> ex : exams) {
            int used = ((Number) ex.get("used_attempts")).intValue();
            int max = ((Number) ex.get("max_attempts")).intValue();
            Object best = ex.get("best_score");
            String scoreStr = best == null ? (used > 0 ? "Chờ chấm tự luận" : "Chưa làm") : (best + "/10");
            String closeDateStr = AiTextUtils.formatVnDateObj(ex.get("close_date"));
            rows.add(List.of(
                    String.valueOf(ex.get("title")),
                    String.valueOf(ex.get("subject_name")),
                    ex.get("duration_min") + " phút",
                    closeDateStr,
                    used + "/" + max,
                    scoreStr));
            if (rows.size() <= 5) {
                sb.append("• **").append(ex.get("title")).append("** (").append(ex.get("subject_name"))
                        .append(", hạn ngày ").append(closeDateStr).append(") — Kết quả: **").append(scoreStr).append("**\n");
            }
        }
        var table = new AiService.StructuredData(
                "TABLE", "Đề ôn tập trực tuyến được giao — Lớp " + className,
                List.of("Tên đề", "Môn", "Thời lượng", "Hạn đóng đề", "Số lượt", "Điểm cao nhất"),
                rows, List.of());
        return personalAnswer(sb.toString().trim(), table, viewer);
    }

    // --- 1B. Giáo viên / GVCN / Tổ trưởng ---

    private Optional<AiService.Answer> tryAnswerTeacher(String norm, UserPrincipal viewer) {
        AcademicYear curYear = years.findByIsCurrentTrue().orElse(null);
        Term curTerm = terms.findByIsCurrentTrue().orElse(null);

        // (0a) Tiết dạy thay được phân công (M12A) — đặt trước lịch dạy chung vì chứa từ "day"
        if (AiTextUtils.containsAny(norm, "day thay", "tiet day thay", "lich day thay", "phan cong day thay")) {
            recordPersonalReadAudit(viewer, "TEACHER_SUBSTITUTIONS", null);
            return Optional.of(answerTeacherSubstitutions(curYear, viewer));
        }

        // (0b) Cảnh báo y tế lớp chủ nhiệm (M9 — CHỈ dị ứng / lưu ý chăm sóc, đặt trước tổng quan lớp chủ nhiệm)
        if (AiTextUtils.containsAny(norm,
                "canh bao y te", "di ung", "luu y suc khoe", "luu y cham soc", "y te lop", "y te cua lop", "cham soc dac biet")) {
            recordPersonalReadAudit(viewer, "HOMEROOM_HEALTH_ALERTS", null);
            return Optional.of(answerHomeroomHealthAlerts(curYear, viewer));
        }

        // (1) Lịch dạy hôm nay / ngày mai / thứ / cả tuần ("hôm nay tôi dạy tiết nào", "dạy tiết nào", "tiết dạy", "lịch dạy"...)
        boolean asksTeacherSchedule = AiTextUtils.containsAny(norm,
                "lich day", "lich giang day", "tiet day", "day tiet", "hom nay day", "ngay mai day",
                "thoi khoa bieu cua toi", "thoi khoa bieu giang day", "day lop nao", "toi day")
                || (AiTextUtils.containsAny(norm, "day")
                && AiTextUtils.containsAny(norm, "hom nay", "ngay mai", "tiet nao", "tiet may",
                "ca tuan", "tuan nay", "thu hai", "thu 2", "thu ba", "thu 3", "thu tu", "thu 4",
                "thu nam", "thu 5", "thu sau", "thu 6", "thu bay", "thu 7", "chu nhat"));
        if (asksTeacherSchedule) {
            recordPersonalReadAudit(viewer, "TEACHER_TIMETABLE", null);
            return Optional.of(answerTeacherTimetable(norm, curTerm, viewer));
        }

        // (2) Lớp chủ nhiệm (sĩ số, HS vắng hôm nay, HS cần lưu ý điểm thấp)
        if (AiTextUtils.containsAny(norm,
                "lop chu nhiem", "chu nhiem", "ai vang", "hoc sinh vang", "hoc sinh can luu y", "diem thap", "si so lop toi")) {
            recordPersonalReadAudit(viewer, "HOMEROOM_OVERVIEW", null);
            return Optional.of(answerHomeroomOverview(curYear, curTerm, viewer));
        }

        // (3) Sổ điểm bộ môn chưa nhập / chưa khóa / chưa công bố
        if (AiTextUtils.containsAny(norm,
                "so diem", "chua nhap", "chua cong bo", "chua khoa", "tien do nhap diem")) {
            recordPersonalReadAudit(viewer, "TEACHER_GRADEBOOKS", null);
            return Optional.of(answerTeacherGradebooks(curTerm, viewer));
        }

        // (4) Kế hoạch tổ chuyên môn chờ duyệt
        if (AiTextUtils.containsAny(norm,
                "ke hoach to", "to chuyen mon", "cho duyet", "bien ban hop to")) {
            recordPersonalReadAudit(viewer, "DEPT_PLANS", null);
            return Optional.of(answerTeacherDepartmentPlans(curYear, viewer));
        }

        // (5) Lịch coi thi tập trung của giáo viên (M8)
        if (AiTextUtils.containsAny(norm, "lich coi thi", "ca coi thi", "phan cong coi thi", "coi thi tap trung", "coi thi")) {
            recordPersonalReadAudit(viewer, "TEACHER_PROCTORING", null);
            return Optional.of(answerTeacherProctoring(curTerm, viewer));
        }

        // (6) Sổ đầu bài cá nhân chưa ghi / chưa ký (M8)
        if (AiTextUtils.containsAny(norm, "so dau bai", "tiet chua ghi", "tiet chua ky", "lich bao giang")) {
            recordPersonalReadAudit(viewer, "TEACHER_LESSON_LOGS", null);
            return Optional.of(answerTeacherLessonLogs(curTerm, viewer));
        }

        return Optional.empty();
    }

    private AiService.Answer answerTeacherTimetable(String norm, Term curTerm, UserPrincipal viewer) {
        if (curTerm == null) {
            return personalAnswer("Hiện chưa có học kỳ hoạt động để tra cứu lịch giảng dạy.", null, viewer);
        }
        String termLabel = AiTextUtils.cleanAcademicDisplayName(curTerm.getName());
        MyTimetableDto tkb;
        try {
            tkb = timetableService.getMyTimetable(curTerm.getId(), null, viewer);
        } catch (AppException ex) {
            return personalAnswer("Thầy/cô hiện chưa có tiết dạy nào trong thời khóa biểu đã công bố của " + termLabel + ".", null, viewer);
        }
        if (tkb.version() == null || tkb.entries().isEmpty()) {
            return personalAnswer("Thầy/cô hiện chưa có tiết dạy nào trong thời khóa biểu đã công bố của " + termLabel + ".", null, viewer);
        }
        Map<String, String> periodTimeMap = new HashMap<>();
        for (PeriodDto p : tkb.periods()) {
            periodTimeMap.put(p.session() + ":" + p.periodNo(), p.startTime() + " - " + p.endTime());
        }

        List<EntryDto> sortedEntries = tkb.entries().stream().sorted(TIMETABLE_ENTRY_ORDER).toList();
        LocalDate today = LocalDate.now(SCHOOL_ZONE);
        Integer targetDay = AiTextUtils.resolveTargetDayOfWeek(norm, today);
        List<EntryDto> filtered = sortedEntries;
        String title = "Lịch giảng dạy cả tuần (" + sortedEntries.size() + " tiết)";
        String prefix = "";

        // Nếu hỏi kết hợp "hôm nay và cả tuần" -> nêu tóm tắt hôm nay ở dòng đầu và liệt kê bảng cả tuần theo thứ tự Thứ Hai..Thứ Bảy
        if (targetDay == null && AiTextUtils.containsAny(norm, "hom nay")) {
            int todayIso = today.getDayOfWeek().getValue();
            long todayCnt = sortedEntries.stream().filter(e -> e.dayOfWeek() == todayIso).count();
            String todayLabel = AiTextUtils.vietnameseDayLabel(todayIso) + " " + AiTextUtils.formatVnDate(today);
            prefix = todayCnt == 0
                    ? ("Hôm nay (" + todayLabel + ") thầy/cô **không có tiết dạy**. Dưới đây là lịch giảng dạy cả tuần:\n")
                    : ("Hôm nay (" + todayLabel + ") thầy/cô có **" + todayCnt + " tiết dạy**. Dưới đây là lịch giảng dạy cả tuần:\n");
        }

        if (targetDay != null) {
            if (targetDay == 7) {
                prefix = "Hôm nay (Chủ Nhật " + AiTextUtils.formatVnDate(today)
                        + ") thầy/cô không có tiết dạy chính khóa. Dưới đây là lịch dạy **Thứ Hai** của thầy/cô:\n";
                filtered = sortedEntries.stream().filter(e -> e.dayOfWeek() == 1).toList();
                title = "Lịch giảng dạy Thứ Hai (" + filtered.size() + " tiết)";
            } else {
                int d = targetDay;
                filtered = sortedEntries.stream().filter(e -> e.dayOfWeek() == d).toList();
                title = "Lịch giảng dạy " + AiTextUtils.vietnameseDayLabel(d) + " (" + filtered.size() + " tiết)";
                if (filtered.isEmpty()) {
                    LocalDate refDate = AiTextUtils.containsAny(norm, "ngay mai") ? today.plusDays(1) : today;
                    String dayHeader = AiTextUtils.containsAny(norm, "hom nay")
                            ? ("Hôm nay (" + AiTextUtils.vietnameseDayLabel(d) + " " + AiTextUtils.formatVnDate(refDate) + ")")
                            : (AiTextUtils.containsAny(norm, "ngay mai")
                            ? ("Ngày mai (" + AiTextUtils.vietnameseDayLabel(d) + " " + AiTextUtils.formatVnDate(refDate) + ")")
                            : ("Vào " + AiTextUtils.vietnameseDayLabel(d)));
                    String noPeriodMsg = dayHeader + " thầy/cô **không có tiết** giảng dạy chính khóa trong thời khóa biểu đã công bố (tổng cả tuần: **"
                            + sortedEntries.size() + " tiết**).";
                    var metrics = new AiService.StructuredData("METRICS", "Lịch dạy " + AiTextUtils.vietnameseDayLabel(d),
                            List.of(), List.of(), List.of(
                            new AiService.MetricItem("Số tiết " + AiTextUtils.vietnameseDayLabel(d), "0 tiết", null),
                            new AiService.MetricItem("Tổng số tiết cả tuần", sortedEntries.size() + " tiết", null)));
                    return personalAnswer(noPeriodMsg, metrics, viewer);
                }
            }
        }

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder(prefix).append("**").append(title).append("**:\n");
        for (EntryDto e : filtered) {
            String dayStr = AiTextUtils.vietnameseDayLabel(e.dayOfWeek());
            String sessStr = "AFTERNOON".equals(e.session()) ? "Chiều" : "Sáng";
            String timeStr = periodTimeMap.getOrDefault(e.session() + ":" + e.periodNo(), "");
            String subj = "HOMEROOM".equals(e.kind()) ? "Sinh hoạt lớp" : e.subjectName();
            rows.add(List.of(dayStr, sessStr, "Tiết " + e.periodNo(), timeStr, e.className(), subj, e.roomName() == null ? "—" : e.roomName()));
            if (rows.size() <= 8) {
                sb.append("• ").append(dayStr).append(" - ").append(sessStr).append(" Tiết ").append(e.periodNo())
                        .append(" (").append(timeStr).append("): Lớp **").append(e.className())
                        .append("** — ").append(subj).append("\n");
            }
        }
        if (rows.size() > 8) {
            sb.append("• ... và ").append(rows.size() - 8).append(" tiết khác trong bảng chi tiết bên dưới.");
        }
        var table = new AiService.StructuredData(
                "TABLE", title,
                List.of("Thứ", "Buổi", "Tiết", "Khung giờ", "Lớp", "Môn", "Phòng"),
                rows, List.of());
        return personalAnswer(sb.toString().trim(), table, viewer);
    }

    private AiService.Answer answerHomeroomOverview(AcademicYear curYear, Term curTerm, UserPrincipal viewer) {
        if (curYear == null) {
            return personalAnswer("Hiện chưa có năm học hiện hành.", null, viewer);
        }
        String curYearLabel = AiTextUtils.cleanAcademicDisplayName(curYear.getName());
        List<Map<String, Object>> homeroomClasses = jdbc.queryForList("""
                SELECT id, name, grade_level
                FROM classes
                WHERE homeroom_teacher_id = ? AND academic_year_id = ?
                ORDER BY id ASC
                """, viewer.getId(), curYear.getId());
        if (homeroomClasses.isEmpty()) {
            return personalAnswer("Trong năm học **" + curYearLabel + "**, thầy/cô không được phân công làm Giáo viên chủ nhiệm lớp nào.", null, viewer);
        }
        long classId = ((Number) homeroomClasses.getFirst().get("id")).longValue();
        String className = String.valueOf(homeroomClasses.getFirst().get("name"));

        Integer activeCount = jdbc.queryForObject(
                "SELECT count(*) FROM enrollments WHERE class_id = ? AND status = 'STUDYING'", Integer.class, classId);
        int siSo = activeCount == null ? 0 : activeCount;

        LocalDate today = LocalDate.now(SCHOOL_ZONE);
        LocalDate latestSessionDate = jdbc.query(
                "SELECT max(session_date) FROM attendance_sessions WHERE class_id = ?",
                rs -> rs.next() && rs.getDate(1) != null ? rs.getDate(1).toLocalDate() : today, classId);
        String latestDateLabel = AiTextUtils.formatVnDate(latestSessionDate);

        List<Map<String, Object>> absentToday = jdbc.queryForList("""
                SELECT DISTINCT st.student_code, u.full_name, r.status
                FROM attendance_records r
                JOIN attendance_sessions s ON s.id = r.session_id
                JOIN students st ON st.id = r.student_id
                JOIN users u ON u.id = st.id
                WHERE s.class_id = ? AND s.session_date = ?
                  AND r.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE')
                ORDER BY st.student_code
                """, classId, java.sql.Date.valueOf(latestSessionDate));

        List<Map<String, Object>> lowScoreStudents = curTerm == null ? List.of() : jdbc.queryForList("""
                SELECT st.student_code, u.full_name,
                       round(avg(sc.value), 1) AS avg_entered,
                       min(sc.value) AS min_cell
                FROM enrollments e
                JOIN students st ON st.id = e.student_id
                JOIN users u ON u.id = st.id
                JOIN scores sc ON sc.student_id = st.id
                JOIN assessments a ON a.id = sc.assessment_id
                WHERE e.class_id = ? AND e.status = 'STUDYING'
                  AND a.class_id = ? AND a.term_id = ? AND sc.value IS NOT NULL
                GROUP BY st.id, st.student_code, u.full_name
                HAVING avg(sc.value) < 5.5 OR min(sc.value) < 4.0
                ORDER BY avg_entered ASC, min_cell ASC
                LIMIT 6
                """, classId, classId, curTerm.getId());

        StringBuilder sb = new StringBuilder();
        sb.append("Tổng quan Lớp chủ nhiệm **").append(className).append("** (Năm học **").append(curYearLabel).append("**):\n")
                .append("• Sĩ số đang học: **").append(siSo).append(" học sinh**\n")
                .append("• Điểm danh ngày gần nhất (**").append(latestDateLabel).append("**): **")
                .append(absentToday.size()).append(" học sinh vắng**");
        if (!absentToday.isEmpty()) {
            sb.append(" (");
            sb.append(absentToday.stream()
                    .map(m -> m.get("full_name") + " - " + labelAttendanceStatus(String.valueOf(m.get("status"))))
                    .collect(Collectors.joining("; ")));
            sb.append(")");
        }
        sb.append("\n• Học sinh cần lưu ý hỗ trợ học lực (điểm trung bình thành phần < 5,5 hoặc có cột < 4,0): **")
                .append(lowScoreStudents.size()).append(" học sinh**.");

        List<List<String>> rows = new ArrayList<>();
        for (Map<String, Object> m : absentToday) {
            rows.add(List.of(String.valueOf(m.get("student_code")), String.valueOf(m.get("full_name")),
                    "Vắng ngày " + latestDateLabel, labelAttendanceStatus(String.valueOf(m.get("status")))));
        }
        for (Map<String, Object> m : lowScoreStudents) {
            rows.add(List.of(String.valueOf(m.get("student_code")), String.valueOf(m.get("full_name")),
                    "Điểm thành phần thấp", "TB: " + m.get("avg_entered") + " (thấp nhất: " + m.get("min_cell") + ")"));
        }

        AiService.StructuredData structured = rows.isEmpty()
                ? new AiService.StructuredData("METRICS", "Lớp chủ nhiệm " + className, List.of(), List.of(), List.of(
                        new AiService.MetricItem("Sĩ số hiện tại", siSo + " HS", null),
                        new AiService.MetricItem("Vắng ngày " + latestDateLabel, absentToday.size() + " HS", null),
                        new AiService.MetricItem("HS cần lưu ý điểm", lowScoreStudents.size() + " HS", null)))
                : new AiService.StructuredData("TABLE", "Danh sách theo dõi Lớp chủ nhiệm " + className,
                        List.of("Mã HS", "Họ và tên", "Nhóm lưu ý", "Chi tiết"), rows, List.of());
        return personalAnswer(sb.toString(), structured, viewer);
    }

    private AiService.Answer answerTeacherGradebooks(Term curTerm, UserPrincipal viewer) {
        if (curTerm == null) {
            return personalAnswer("Hiện chưa có học kỳ đang hoạt động.", null, viewer);
        }
        String termLabel = AiTextUtils.cleanAcademicDisplayName(curTerm.getName());
        List<Map<String, Object>> list = jdbc.queryForList("""
                SELECT DISTINCT ON (a.class_id, a.subject_id)
                       c.name AS class_name, s.name AS subject_name, a.subject_id,
                       COALESCE(gb.status, 'UNINITIALIZED') AS gb_status,
                       (SELECT count(*) FROM scores sc JOIN assessments asmt ON asmt.id = sc.assessment_id
                        WHERE asmt.class_id = a.class_id AND asmt.term_id = ? AND asmt.subject_id = a.subject_id) AS entered_cells
                FROM teaching_assignments a
                JOIN classes c ON c.id = a.class_id
                JOIN subjects s ON s.id = a.subject_id
                LEFT JOIN gradebooks gb ON gb.class_id = a.class_id AND gb.term_id = ? AND gb.subject_id = a.subject_id
                WHERE a.teacher_id = ?
                  AND c.academic_year_id = ?
                  AND (a.term_id = ? OR a.term_id IS NULL)
                  AND a.subject_id <> 'CHUYEN_DE'
                ORDER BY a.class_id, a.subject_id
                """, curTerm.getId(), curTerm.getId(), viewer.getId(), curTerm.getAcademicYear().getId(), curTerm.getId());

        if (list.isEmpty()) {
            return personalAnswer("Thầy/cô hiện chưa có phân công sổ điểm bộ môn trong " + termLabel + ".", null, viewer);
        }
        long notPublished = list.stream().filter(m -> !"PUBLISHED".equals(m.get("gb_status"))).count();
        List<List<String>> rows = new ArrayList<>();
        for (Map<String, Object> m : list) {
            rows.add(List.of(
                    String.valueOf(m.get("class_name")),
                    String.valueOf(m.get("subject_name")),
                    labelGradebookStatus(String.valueOf(m.get("gb_status"))),
                    m.get("entered_cells") + " ô điểm"));
        }
        String msg = "Tiến độ sổ điểm bộ môn của thầy/cô trong **" + termLabel + "**: tổng cộng **"
                + list.size() + " sổ điểm**, trong đó **" + notPublished + " sổ** chưa công bố cuối kỳ.";
        var table = new AiService.StructuredData(
                "TABLE", "Trạng thái sổ điểm được phân công — " + termLabel,
                List.of("Lớp", "Môn học", "Trạng thái sổ", "Số ô điểm đã nhập"), rows, List.of());
        return personalAnswer(msg, table, viewer);
    }

    private AiService.Answer answerTeacherDepartmentPlans(AcademicYear curYear, UserPrincipal viewer) {
        List<Map<String, Object>> depts = jdbc.queryForList("""
                SELECT dm.department_id, d.name AS dept_name, dm.role_in_dept
                FROM department_members dm
                JOIN departments d ON d.id = dm.department_id
                WHERE dm.user_id = ? AND d.is_active = TRUE
                """, viewer.getId());
        if (depts.isEmpty()) {
            return personalAnswer("Tài khoản của thầy/cô hiện chưa gắn với tổ chuyên môn đang hoạt động.", null, viewer);
        }
        String deptId = String.valueOf(depts.getFirst().get("department_id"));
        String deptName = String.valueOf(depts.getFirst().get("dept_name"));

        List<Map<String, Object>> plans = jdbc.queryForList("""
                SELECT dp.title, dp.plan_type, dp.status, dp.progress_percent, u.full_name AS author_name
                FROM dept_plans dp
                JOIN users u ON u.id = dp.author_id
                WHERE dp.department_id = ?
                  AND (? IS NULL OR dp.academic_year_id = ?)
                ORDER BY (dp.status = 'SUBMITTED') DESC, dp.id DESC
                LIMIT 12
                """, deptId, curYear == null ? null : curYear.getId(), curYear == null ? null : curYear.getId());

        long pendingCnt = plans.stream().filter(p -> "SUBMITTED".equals(p.get("status"))).count();
        List<List<String>> rows = plans.stream().map(p -> List.of(
                String.valueOf(p.get("title")),
                String.valueOf(p.get("author_name")),
                labelDeptPlanStatus(String.valueOf(p.get("status"))),
                p.get("progress_percent") + "%")).toList();

        String msg = "**" + deptName + "** hiện có **" + pendingCnt + " kế hoạch chờ duyệt** trên tổng số **"
                + plans.size() + " kế hoạch** trong năm học.";
        AiService.StructuredData table = rows.isEmpty() ? null : new AiService.StructuredData(
                "TABLE", "Kế hoạch chuyên môn — " + deptName,
                List.of("Tiêu đề kế hoạch", "Người lập", "Trạng thái", "Tiến độ"), rows, List.of());
        return personalAnswer(msg, table, viewer);
    }

    // --- 1C. Giáo vụ / Ban Giám hiệu ---

    private Optional<AiService.Answer> tryAnswerRegistrarOrBgh(String norm, UserPrincipal viewer) {
        AcademicYear curYear = years.findByIsCurrentTrue().orElse(null);
        Term curTerm = terms.findByIsCurrentTrue().orElse(null);

        boolean asksAttendance = AiTextUtils.containsAny(norm,
                "chuyen can", "ti le chuyen can", "vang toan truong", "diem danh");
        boolean asksHeadcount = AiTextUtils.containsAny(norm,
                "si so", "bao nhieu hoc sinh", "thong ke hoc sinh", "tong quan truong", "tong quan si so");
        boolean asksPriorAcademic = AiTextUtils.containsAny(norm,
                "pho hoc luc", "pho ket qua", "ket qua hoc tap va danh hieu",
                "ket qua nam truoc", "ket qua nam hoc truoc", "xep loai nam truoc",
                "tong ket nam truoc", "danh hieu nam truoc", "danh hieu nam hoc truoc")
                || (AiTextUtils.containsAny(norm, "nam truoc", "nam hoc truoc")
                && AiTextUtils.containsAny(norm, "ket qua", "hoc tap", "hoc luc", "danh hieu", "pho"));
        boolean asksTimetableOrGradebooks = AiTextUtils.containsAny(norm,
                "thoi khoa bieu da cong bo", "thoi khoa bieu hoc ky", "thoi khoa bieu toan truong",
                "so diem khoa", "so diem da khoa", "chua khoa", "tien do so diem",
                "cong bo so diem", "khoa va cong bo", "tinh hinh khoa", "so diem hien nay");
        boolean asksStaffLeaves = AiTextUtils.containsAny(norm,
                "don nghi", "nghi phep", "don xin nghi", "giao vien nghi");
        boolean asksOverdueCorrespondence = AiTextUtils.containsAny(norm,
                "cong van", "van thu", "van ban qua han");

        if (!asksAttendance && !asksHeadcount && !asksPriorAcademic && !asksTimetableOrGradebooks
                && !asksStaffLeaves && !asksOverdueCorrespondence) {
            return Optional.empty();
        }
        recordPersonalReadAudit(viewer, "SCHOOL_EXECUTIVE_SUMMARY", null);

        if (asksStaffLeaves || asksOverdueCorrespondence) {
            return Optional.of(answerBghStaffLeavesAndCorrespondence(asksStaffLeaves, asksOverdueCorrespondence, viewer));
        }

        if (asksAttendance && curYear != null) {
            String curYearLabel = AiTextUtils.cleanAcademicDisplayName(curYear.getName());
            LocalDate maxDate = jdbc.query("""
                    SELECT max(s.session_date) FROM attendance_sessions s
                    JOIN classes c ON c.id = s.class_id WHERE c.academic_year_id = ?
                    """, rs -> rs.next() && rs.getDate(1) != null ? rs.getDate(1).toLocalDate() : LocalDate.now(SCHOOL_ZONE),
                    curYear.getId());
            LocalDate weekStart = maxDate.minusDays(6);
            String weekStartStr = AiTextUtils.formatVnDate(weekStart);
            String maxDateStr = AiTextUtils.formatVnDate(maxDate);

            Map<String, Object> weekStats = jdbc.queryForMap("""
                    SELECT count(*) AS total_marks,
                           count(*) FILTER (WHERE r.status IN ('PRESENT', 'LATE')) AS present_marks,
                           count(*) FILTER (WHERE r.status = 'EXCUSED_ABSENCE') AS excused_marks,
                           count(*) FILTER (WHERE r.status = 'UNEXCUSED_ABSENCE') AS unexcused_marks
                    FROM attendance_records r
                    JOIN attendance_sessions s ON s.id = r.session_id
                    JOIN classes c ON c.id = s.class_id
                    WHERE c.academic_year_id = ? AND s.session_date BETWEEN ? AND ?
                    """, curYear.getId(), java.sql.Date.valueOf(weekStart), java.sql.Date.valueOf(maxDate));

            long total = ((Number) weekStats.get("total_marks")).longValue();
            long present = ((Number) weekStats.get("present_marks")).longValue();
            long excused = ((Number) weekStats.get("excused_marks")).longValue();
            long unexcused = ((Number) weekStats.get("unexcused_marks")).longValue();
            String rate = total == 0 ? "100,0%" : String.format(Locale.US, "%.2f%%", (present * 100.0) / total).replace('.', ',');

            List<List<String>> byGrade = jdbc.query("""
                    SELECT c.grade_level,
                           count(*) AS total_m,
                           count(*) FILTER (WHERE r.status IN ('PRESENT', 'LATE')) AS pres_m,
                           count(*) FILTER (WHERE r.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE')) AS abs_m
                    FROM attendance_records r
                    JOIN attendance_sessions s ON s.id = r.session_id
                    JOIN classes c ON c.id = s.class_id
                    WHERE c.academic_year_id = ? AND s.session_date BETWEEN ? AND ?
                    GROUP BY c.grade_level ORDER BY c.grade_level
                    """, (rs, i) -> {
                long tm = rs.getLong(2);
                long pm = rs.getLong(3);
                String grRate = tm == 0 ? "100%" : String.format(Locale.US, "%.2f%%", (pm * 100.0) / tm).replace('.', ',');
                return List.of("Khối " + rs.getInt(1), Long.toString(tm), Long.toString(rs.getLong(4)), grRate);
            }, curYear.getId(), java.sql.Date.valueOf(weekStart), java.sql.Date.valueOf(maxDate));

            String msg = "Báo cáo chuyên cần toàn trường tuần gần nhất (**" + weekStartStr + "** → **" + maxDateStr + "**, năm học **" + curYearLabel + "**):\n"
                    + "• Tỉ lệ chuyên cần toàn trường: **" + rate + "** (" + present + "/" + total + " lượt điểm danh có mặt)\n"
                    + "• Số lượt vắng có phép: **" + excused + "** | Vắng không phép: **" + unexcused + "**";
            var table = new AiService.StructuredData(
                    "TABLE", "Tỉ lệ chuyên cần theo khối (" + weekStartStr + " đến " + maxDateStr + ")",
                    List.of("Khối lớp", "Tổng lượt điểm danh", "Số lượt vắng", "Tỉ lệ chuyên cần"), byGrade, List.of());
            return Optional.of(personalAnswer(msg, table, viewer));
        }

        if (asksPriorAcademic) {
            List<Map<String, Object>> priorYears = jdbc.queryForList("""
                    SELECT ay.id, ay.name
                    FROM academic_years ay
                    WHERE EXISTS (SELECT 1 FROM student_year_results syr WHERE syr.academic_year_id = ay.id AND syr.learning_result IS NOT NULL)
                    ORDER BY ay.start_date DESC LIMIT 1
                    """);
            if (priorYears.isEmpty()) {
                return Optional.of(personalAnswer("Chưa có dữ liệu tổng kết năm học trước trong hệ thống.", null, viewer));
            }
            long pyId = ((Number) priorYears.getFirst().get("id")).longValue();
            String pyName = AiTextUtils.cleanAcademicDisplayName(String.valueOf(priorYears.getFirst().get("name")));
            Map<String, Object> dist = jdbc.queryForMap("""
                    SELECT count(*) AS total_stu,
                           count(*) FILTER (WHERE learning_result = 'TOT') AS l_tot,
                           count(*) FILTER (WHERE learning_result = 'KHA') AS l_kha,
                           count(*) FILTER (WHERE learning_result = 'DAT') AS l_dat,
                           count(*) FILTER (WHERE learning_result = 'CHUA_DAT') AS l_cd,
                           count(*) FILTER (WHERE title = 'HS_XUAT_SAC') AS hs_xs,
                           count(*) FILTER (WHERE title = 'HS_GIOI') AS hs_gioi
                    FROM student_year_results
                    WHERE academic_year_id = ?
                    """, pyId);
            int total = ((Number) dist.get("total_stu")).intValue();
            int tot = ((Number) dist.get("l_tot")).intValue();
            int kha = ((Number) dist.get("l_kha")).intValue();
            int dat = ((Number) dist.get("l_dat")).intValue();
            int cd = ((Number) dist.get("l_cd")).intValue();
            int xs = ((Number) dist.get("hs_xs")).intValue();
            int gioi = ((Number) dist.get("hs_gioi")).intValue();

            String msg = "Phổ kết quả học tập và danh hiệu năm học **" + pyName + "** (tổng **" + total + " học sinh**):\n"
                    + "• Học tập: Tốt **" + tot + "** | Khá **" + kha + "** | Đạt **" + dat + "** | Chưa đạt **" + cd + "**\n"
                    + "• Danh hiệu khen thưởng: Học sinh Xuất sắc **" + xs + "** | Học sinh Giỏi **" + gioi + "**";
            var metrics = new AiService.StructuredData("METRICS", "Phổ học lực & Danh hiệu (" + pyName + ")", List.of(), List.of(), List.of(
                    new AiService.MetricItem("Tổng học sinh", total + " HS", null),
                    new AiService.MetricItem("Mức Tốt", tot + " HS", null),
                    new AiService.MetricItem("Mức Khá", kha + " HS", null),
                    new AiService.MetricItem("Mức Đạt", dat + " HS", null),
                    new AiService.MetricItem("Mức Chưa đạt", cd + " HS", null),
                    new AiService.MetricItem("HS Xuất sắc / Giỏi", xs + " / " + gioi, null)));
            return Optional.of(personalAnswer(msg, metrics, viewer));
        }

        // Tổng hợp Sĩ số + TKB công bố + Sổ điểm khóa/chưa khóa
        if (curYear == null) {
            return Optional.empty();
        }
        String curYearLabel = AiTextUtils.cleanAcademicDisplayName(curYear.getName());
        int totalStudents = OptionalInt("""
                SELECT count(*) FROM enrollments e
                JOIN classes c ON c.id = e.class_id
                WHERE c.academic_year_id = ? AND e.status = 'STUDYING'
                """, curYear.getId());
        int totalClasses = OptionalInt("SELECT count(*) FROM classes WHERE academic_year_id = ?", curYear.getId());
        List<List<String>> gradeCounts = jdbc.query("""
                SELECT c.grade_level, count(DISTINCT c.id) AS cls_cnt, count(e.id) AS stu_cnt
                FROM classes c
                LEFT JOIN enrollments e ON e.class_id = c.id AND e.status = 'STUDYING'
                WHERE c.academic_year_id = ?
                GROUP BY c.grade_level ORDER BY c.grade_level
                """, (rs, i) -> List.of("Khối " + rs.getInt(1), rs.getInt(2) + " lớp", rs.getInt(3) + " học sinh"),
                curYear.getId());

        String tkbStatusText = "Chưa có học kỳ";
        int gbOpen = 0, gbLocked = 0, gbPub = 0;
        if (curTerm != null) {
            List<String> pubNames = jdbc.queryForList(
                    "SELECT name FROM timetable_versions WHERE term_id = ? AND status = 'PUBLISHED' ORDER BY id DESC LIMIT 1",
                    String.class, curTerm.getId());
            tkbStatusText = pubNames.isEmpty() ? "Chưa công bố bản chính thức" : ("Đã công bố (" + pubNames.getFirst() + ")");

            Map<String, Object> gbMap = jdbc.queryForMap("""
                    SELECT count(*) FILTER (WHERE status = 'OPEN') AS g_open,
                           count(*) FILTER (WHERE status = 'LOCKED') AS g_locked,
                           count(*) FILTER (WHERE status = 'PUBLISHED') AS g_pub
                    FROM gradebooks WHERE term_id = ?
                    """, curTerm.getId());
            gbOpen = ((Number) gbMap.get("g_open")).intValue();
            gbLocked = ((Number) gbMap.get("g_locked")).intValue();
            gbPub = ((Number) gbMap.get("g_pub")).intValue();
        }

        String termText = curTerm == null ? "" : AiTextUtils.cleanAcademicDisplayName(curTerm.getName());
        String msg = "Số liệu điều hành toàn trường năm học **" + curYearLabel + "**:\n"
                + "• Tổng sĩ số đang học: **" + totalStudents + " học sinh** / **" + totalClasses + " lớp**\n"
                + "• Thời khóa biểu " + termText + ": **" + tkbStatusText + "**\n"
                + "• Tiến độ sổ điểm học kỳ hiện tại: Đang mở nhập: **" + gbOpen
                + "** | Đã khóa sổ: **" + gbLocked + "** | Đã công bố: **" + gbPub + "**";
        var table = new AiService.StructuredData(
                "TABLE", "Quy mô lớp và sĩ số theo khối — " + curYearLabel,
                List.of("Khối", "Số lớp", "Sĩ số đang học"), gradeCounts, List.of());
        return Optional.of(personalAnswer(msg, table, viewer));
    }

    private AiService.Answer answerStudentCentralizedExam(
            Long studentId, String stuLabel, Term curTerm, UserPrincipal viewer) {
        if (curTerm == null) {
            return personalAnswer("Hiện chưa có học kỳ đang hoạt động để tra cứu kỳ thi tập trung.", null, viewer);
        }
        List<Map<String, Object>> sessions = jdbc.queryForList("""
                SELECT es.id, es.name, es.exam_type, es.status, er.registration_no
                FROM exam_registrations er
                JOIN exam_sessions es ON es.id = er.session_id
                WHERE er.student_id = ? AND es.term_id = ? AND es.status <> 'DRAFT'
                ORDER BY es.start_date DESC, es.id DESC
                LIMIT 1
                """, studentId, curTerm.getId());
        if (sessions.isEmpty()) {
            return personalAnswer("Hiện chưa có lịch thi tập trung hoặc số báo danh của **" + stuLabel + "** trong học kỳ này.", null, viewer);
        }
        long sessionId = ((Number) sessions.getFirst().get("id")).longValue();
        String sessionName = String.valueOf(sessions.getFirst().get("name"));
        String sbd = String.valueOf(sessions.getFirst().get("registration_no"));

        List<Map<String, Object>> slots = jdbc.queryForList("""
                SELECT s.name AS subject_name, sch.exam_date, sch.start_time, sch.end_time,
                       rm.name AS room_name, ec.seat_col, ec.seat_row, ec.seat_no
                FROM exam_candidates ec
                JOIN exam_schedules sch ON sch.id = ec.schedule_id
                JOIN subjects s ON s.id = sch.subject_id
                JOIN exam_rooms er ON er.id = ec.exam_room_id
                JOIN rooms rm ON rm.id = er.room_id
                WHERE ec.session_id = ? AND ec.student_id = ?
                ORDER BY sch.exam_date ASC, sch.start_time ASC
                """, sessionId, studentId);

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        sb.append("Thông tin dự thi **").append(sessionName).append("** của **").append(stuLabel)
                .append("** — Số báo danh: **`").append(sbd).append("`** (**").append(slots.size()).append(" môn thi**):\n");
        for (Map<String, Object> sl : slots) {
            String dateStr = AiTextUtils.formatVnDateObj(sl.get("exam_date"));
            String timeStr = String.valueOf(sl.get("start_time")).substring(0, 5) + " - " + String.valueOf(sl.get("end_time")).substring(0, 5);
            String seatStr = "D" + sl.get("seat_col") + "-B" + sl.get("seat_row") + " (Ghế " + sl.get("seat_no") + ")";
            rows.add(List.of(String.valueOf(sl.get("subject_name")), dateStr, timeStr, String.valueOf(sl.get("room_name")), seatStr));
            if (rows.size() <= 5) {
                sb.append("• **").append(sl.get("subject_name")).append("**: ngày **").append(dateStr)
                        .append("** (").append(timeStr).append(") — ").append(sl.get("room_name"))
                        .append(", vị trí **").append(seatStr).append("**\n");
            }
        }
        AiService.StructuredData table = rows.isEmpty() ? null : new AiService.StructuredData(
                "TABLE", sessionName + " — SBD " + sbd,
                List.of("Môn thi", "Ngày thi", "Giờ thi", "Phòng thi", "Vị trí ghế"), rows, List.of());
        return personalAnswer(sb.toString().trim(), table, viewer);
    }

    private AiService.Answer answerStudentFees(
            Long studentId, String stuLabel, AcademicYear curYear, UserPrincipal viewer) {
        if (curYear == null) {
            return personalAnswer("Hiện chưa có năm học hiện hành để tra cứu khoản thu.", null, viewer);
        }
        String yearLabel = AiTextUtils.cleanAcademicDisplayName(curYear.getName());
        String legalNote = "Học phí công lập được miễn theo Nghị quyết 217/2025/QH15 (0 đ); các khoản BHYT & dịch vụ là số tiền minh họa ghi nhận nội bộ.";

        List<Map<String, Object>> invoices = jdbc.queryForList("""
                SELECT id, invoice_no, total_amount_vnd, discount_amount_vnd, payable_amount_vnd,
                       paid_amount_vnd, due_date, status, payment_method
                FROM fee_invoices
                WHERE student_id = ? AND academic_year_id = ?
                ORDER BY id DESC LIMIT 1
                """, studentId, curYear.getId());

        if (invoices.isEmpty()) {
            String msg = "Chưa có phiếu thu phát sinh trong năm học **" + yearLabel + "** cho **" + stuLabel
                    + "**.\n• " + legalNote;
            var metrics = new AiService.StructuredData("METRICS", "Khoản thu năm học " + yearLabel, List.of(), List.of(), List.of(
                    new AiService.MetricItem("Tổng phải nộp", "0 đ", null),
                    new AiService.MetricItem("Đã nộp", "0 đ", null),
                    new AiService.MetricItem("Còn phải nộp", "0 đ", null)));
            return personalAnswer(msg, metrics, viewer);
        }

        Map<String, Object> inv = invoices.getFirst();
        long invId = ((Number) inv.get("id")).longValue();
        long payable = ((Number) inv.get("payable_amount_vnd")).longValue();
        long paid = ((Number) inv.get("paid_amount_vnd")).longValue();
        long discount = ((Number) inv.get("discount_amount_vnd")).longValue();
        long remaining = Math.max(0L, payable - paid);
        String dueDateStr = AiTextUtils.formatVnDateObj(inv.get("due_date"));
        String statusLabel = labelFeeStatus(String.valueOf(inv.get("status")));

        List<Map<String, Object>> items = jdbc.queryForList("""
                SELECT category_name, fee_group, original_amount_vnd, discount_amount_vnd, payable_amount_vnd
                FROM fee_invoice_items
                WHERE invoice_id = ?
                ORDER BY id ASC
                """, invId);

        List<List<String>> rows = new ArrayList<>();
        for (Map<String, Object> it : items) {
            rows.add(List.of(
                    String.valueOf(it.get("category_name")),
                    labelFeeGroup(String.valueOf(it.get("fee_group"))),
                    formatVnd(((Number) it.get("original_amount_vnd")).longValue()),
                    formatVnd(((Number) it.get("discount_amount_vnd")).longValue()),
                    formatVnd(((Number) it.get("payable_amount_vnd")).longValue())));
        }

        StringBuilder sb = new StringBuilder();
        sb.append("Thông tin khoản thu năm học **").append(yearLabel).append("** của **").append(stuLabel)
                .append("** (Phiếu `").append(inv.get("invoice_no")).append("` — **").append(statusLabel).append("**):\n")
                .append("• Tổng phải nộp: **").append(formatVnd(payable)).append("**")
                .append(discount > 0 ? " (đã miễn giảm " + formatVnd(discount) + ")" : "")
                .append(" | Đã nộp: **").append(formatVnd(paid)).append("** | Còn lại: **")
                .append(formatVnd(remaining)).append("**\n")
                .append("• Hạn nộp: **").append(dueDateStr).append("**\n")
                .append("• *").append(legalNote).append("*");

        AiService.StructuredData data = rows.isEmpty()
                ? new AiService.StructuredData("METRICS", "Khoản thu năm học " + yearLabel, List.of(), List.of(), List.of(
                        new AiService.MetricItem("Tổng phải nộp", formatVnd(payable), null),
                        new AiService.MetricItem("Đã nộp", formatVnd(paid), null),
                        new AiService.MetricItem("Còn lại", formatVnd(remaining), statusLabel)))
                : new AiService.StructuredData("TABLE", "Chi tiết khoản thu năm học " + yearLabel + " — " + stuLabel,
                        List.of("Khoản thu", "Nhóm", "Mức thu", "Miễn giảm", "Phải nộp"), rows, List.of());
        return personalAnswer(sb.toString(), data, viewer);
    }

    private AiService.Answer answerStudentParentMeetings(
            Long studentId, String stuLabel, AcademicYear curYear, UserPrincipal viewer) {
        if (curYear == null) {
            return personalAnswer("Hiện chưa có năm học hiện hành để tra cứu lịch họp phụ huynh.", null, viewer);
        }
        String yearLabel = AiTextUtils.cleanAcademicDisplayName(curYear.getName());
        Optional<Enrollment> enr = enrollments.findByStudentIdAndAcademicYearId(studentId, curYear.getId());
        if (enr.isEmpty()) {
            return personalAnswer("Học sinh **" + stuLabel + "** hiện không có lớp đang học trong năm học **"
                    + yearLabel + "** để tra cứu lịch họp phụ huynh.", null, viewer);
        }
        long classId = enr.get().getClassEntity().getId();
        String className = enr.get().getClassEntity().getName();

        List<Map<String, Object>> meetings = jdbc.queryForList("""
                SELECT pm.title, pm.phase, pm.meeting_date, pm.start_time, pm.end_time,
                       pm.location, pm.status, pmp.rsvp_status
                FROM parent_meetings pm
                LEFT JOIN parent_meeting_participants pmp
                       ON pmp.meeting_id = pm.id AND pmp.student_id = ?
                WHERE pm.class_id = ? AND pm.academic_year_id = ? AND pm.status <> 'CANCELLED'
                ORDER BY pm.meeting_date DESC, pm.start_time DESC
                LIMIT 10
                """, studentId, classId, curYear.getId());

        if (meetings.isEmpty()) {
            return personalAnswer("Lớp **" + className + "** của **" + stuLabel
                    + "** hiện chưa có lịch họp phụ huynh nào được tạo trong năm học **" + yearLabel + "**.", null, viewer);
        }

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        sb.append("Lịch họp phụ huynh Lớp **").append(className).append("** (năm học **").append(yearLabel)
                .append("**) của **").append(stuLabel).append("** (gồm **").append(meetings.size()).append(" buổi**):\n");
        for (Map<String, Object> m : meetings) {
            String dStr = AiTextUtils.formatVnDateObj(m.get("meeting_date"));
            String tStr = formatTimeRange(m.get("start_time"), m.get("end_time"));
            String stLabel = labelParentMeetingStatus(String.valueOf(m.get("status")));
            String rsvpLabel = labelRsvpStatus(m.get("rsvp_status") == null ? null : String.valueOf(m.get("rsvp_status")));
            rows.add(List.of(
                    String.valueOf(m.get("title")),
                    dStr,
                    tStr,
                    String.valueOf(m.get("location")),
                    stLabel,
                    rsvpLabel));
            if (rows.size() <= 4) {
                sb.append("• **").append(m.get("title")).append("**: ngày **").append(dStr).append("** (")
                        .append(tStr).append(") tại **").append(m.get("location")).append("** — ")
                        .append(stLabel).append(" (Phản hồi tham dự: **").append(rsvpLabel).append("**)\n");
            }
        }
        var table = new AiService.StructuredData(
                "TABLE", "Lịch họp phụ huynh — Lớp " + className,
                List.of("Buổi họp", "Ngày", "Giờ", "Địa điểm", "Trạng thái", "Xác nhận tham dự"), rows, List.of());
        return personalAnswer(sb.toString().trim(), table, viewer);
    }

    private AiService.Answer answerStudentClubs(
            Long studentId, String stuLabel, AcademicYear curYear, UserPrincipal viewer) {
        List<Map<String, Object>> clubs = curYear == null
                ? jdbc.queryForList("""
                        SELECT c.id, c.name, c.schedule_text, c.status, u.full_name AS leader_name,
                               (m.joined_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS joined_date
                        FROM school_club_memberships m
                        JOIN school_clubs c ON c.id = m.club_id
                        JOIN users u ON u.id = c.leader_id
                        WHERE m.student_id = ? AND m.left_at IS NULL
                        ORDER BY c.id ASC
                        """, studentId)
                : jdbc.queryForList("""
                        SELECT c.id, c.name, c.schedule_text, c.status, u.full_name AS leader_name,
                               (m.joined_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS joined_date
                        FROM school_club_memberships m
                        JOIN school_clubs c ON c.id = m.club_id
                        JOIN users u ON u.id = c.leader_id
                        WHERE m.student_id = ? AND m.left_at IS NULL AND c.academic_year_id = ?
                        ORDER BY c.id ASC
                        """, studentId, curYear.getId());

        if (clubs.isEmpty()) {
            return personalAnswer("Hiện **" + stuLabel
                    + "** chưa đăng ký tham gia câu lạc bộ nào trong năm học này. Bạn có thể xem danh sách CLB đang mở tại mục Câu lạc bộ trong cổng nội bộ.", null, viewer);
        }

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        sb.append("**").append(stuLabel).append("** hiện đang tham gia **").append(clubs.size())
                .append(" câu lạc bộ**:\n");
        for (Map<String, Object> c : clubs) {
            long clubId = ((Number) c.get("id")).longValue();
            List<Map<String, Object>> nextMeet = jdbc.queryForList("""
                    SELECT title, (starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS m_date, location
                    FROM school_club_meetings
                    WHERE club_id = ? AND starts_at >= CURRENT_TIMESTAMP
                    ORDER BY starts_at ASC LIMIT 1
                    """, clubId);
            String nextStr = nextMeet.isEmpty() ? "Theo lịch định kỳ"
                    : (nextMeet.getFirst().get("title") + " (" + AiTextUtils.formatVnDateObj(nextMeet.getFirst().get("m_date"))
                    + " — " + nextMeet.getFirst().get("location") + ")");
            rows.add(List.of(
                    String.valueOf(c.get("name")),
                    String.valueOf(c.get("schedule_text")),
                    String.valueOf(c.get("leader_name")),
                    AiTextUtils.formatVnDateObj(c.get("joined_date")),
                    nextStr));
            sb.append("• **").append(c.get("name")).append("** — Lịch: ").append(c.get("schedule_text"))
                    .append(" (Phụ trách: ").append(c.get("leader_name")).append(")\n");
        }
        var table = new AiService.StructuredData(
                "TABLE", "Câu lạc bộ đang tham gia — " + stuLabel,
                List.of("Câu lạc bộ", "Lịch sinh hoạt", "GV phụ trách", "Ngày tham gia", "Buổi sinh hoạt tới"),
                rows, List.of());
        return personalAnswer(sb.toString().trim(), table, viewer);
    }

    private AiService.Answer answerStudentGraduationExam(
            Long studentId, String stuLabel, AcademicYear curYear, UserPrincipal viewer) {
        if (curYear == null) {
            return personalAnswer("Hiện chưa có năm học hiện hành để tra cứu đăng ký thi tốt nghiệp THPT.", null, viewer);
        }
        String yearLabel = AiTextUtils.cleanAcademicDisplayName(curYear.getName());
        Optional<Enrollment> enr = enrollments.findByStudentIdAndAcademicYearId(studentId, curYear.getId());
        if (enr.isPresent() && enr.get().getClassEntity().getGradeLevel() != 12) {
            int grade = enr.get().getClassEntity().getGradeLevel();
            return personalAnswer("Học sinh **" + stuLabel + "** hiện đang học **Khối " + grade + "** (Lớp **"
                    + enr.get().getClassEntity().getName() + "**, năm học **" + yearLabel
                    + "**) nên chưa thuộc diện đăng ký kỳ thi tốt nghiệp THPT (áp dụng cho học sinh Khối 12).", null, viewer);
        }

        List<Map<String, Object>> regs = jdbc.queryForList("""
                SELECT ge.name AS exam_name, ge.exam_date, ge.registration_opens, ge.registration_closes,
                       gc.status, gc.elective_first, gc.elective_second, gc.exam_number,
                       gc.has_application, gc.has_photo, gc.identity_verified, gc.awards_evidence,
                       gc.recommended_graduated, gc.decision_reference
                FROM graduation_candidates gc
                JOIN graduation_exams ge ON ge.id = gc.exam_id
                WHERE gc.student_id = ? AND gc.academic_year_id = ?
                ORDER BY ge.exam_date DESC LIMIT 1
                """, studentId, curYear.getId());

        if (regs.isEmpty()) {
            return personalAnswer("Hiện chưa có hồ sơ đăng ký kỳ thi tốt nghiệp THPT trong năm học **"
                    + yearLabel + "** của **" + stuLabel + "**.", null, viewer);
        }

        Map<String, Object> r = regs.getFirst();
        String statusLabel = labelGraduationStatus(String.valueOf(r.get("status")));
        String elec1 = resolveSubjectDisplayName(r.get("elective_first") == null ? null : String.valueOf(r.get("elective_first")));
        String elec2 = resolveSubjectDisplayName(r.get("elective_second") == null ? null : String.valueOf(r.get("elective_second")));
        String electivesStr = (elec1 == null || elec2 == null) ? "Chưa chọn môn tự chọn" : (elec1 + " & " + elec2);
        String sbd = r.get("exam_number") == null ? "Chưa cấp" : String.valueOf(r.get("exam_number"));
        String examDateStr = AiTextUtils.formatVnDateObj(r.get("exam_date"));
        String closeDateStr = AiTextUtils.formatVnDateObj(r.get("registration_closes"));
        boolean hasApp = Boolean.TRUE.equals(r.get("has_application"));
        boolean hasPhoto = Boolean.TRUE.equals(r.get("has_photo"));
        boolean hasId = Boolean.TRUE.equals(r.get("identity_verified"));
        String checklistStr = "Đơn ĐK: " + (hasApp ? "Đã nộp" : "Chưa")
                + " | Ảnh hồ sơ: " + (hasPhoto ? "Đã nộp" : "Chưa")
                + " | Xác minh CCCD: " + (hasId ? "Đã xong" : "Chưa");

        StringBuilder sb = new StringBuilder();
        sb.append("Hồ sơ **").append(r.get("exam_name")).append("** của **").append(stuLabel).append("**:\n")
                .append("• Trạng thái hồ sơ: **").append(statusLabel).append("**\n")
                .append("• 02 môn tự chọn thi tốt nghiệp (cùng 02 môn bắt buộc Toán, Ngữ văn): **").append(electivesStr).append("**\n")
                .append("• Số báo danh: **").append(sbd).append("** | Ngày thi dự kiến: **").append(examDateStr)
                .append("** (Hạn đăng ký: **").append(closeDateStr).append("**)\n")
                .append("• Kiểm tra hồ sơ giấy: ").append(checklistStr);
        if (r.get("decision_reference") != null) {
            boolean passed = Boolean.TRUE.equals(r.get("recommended_graduated"));
            sb.append("\n• Kết quả xét tốt nghiệp: **").append(passed ? "Đủ điều kiện công nhận tốt nghiệp" : "Chưa đủ điều kiện")
                    .append("** (Số QĐ: ").append(r.get("decision_reference")).append(")");
        }

        var metrics = new AiService.StructuredData("METRICS", String.valueOf(r.get("exam_name")) + " — " + stuLabel,
                List.of(), List.of(), List.of(
                new AiService.MetricItem("Trạng thái", statusLabel, null),
                new AiService.MetricItem("Môn tự chọn", electivesStr, null),
                new AiService.MetricItem("Số báo danh", sbd, null),
                new AiService.MetricItem("Ngày thi", examDateStr, null)));
        return personalAnswer(sb.toString(), metrics, viewer);
    }

    private AiService.Answer answerTeacherSubstitutions(AcademicYear curYear, UserPrincipal viewer) {
        List<Map<String, Object>> subs = jdbc.queryForList("""
                SELECT ss.lesson_date, ss.session, ss.period_no, c.name AS class_name,
                       s.name AS subject_name, orig.full_name AS original_teacher_name,
                       COALESCE(ss.note, '') AS note
                FROM staff_substitutions ss
                JOIN classes c ON c.id = ss.class_id
                JOIN subjects s ON s.id = ss.subject_id
                JOIN users orig ON orig.id = ss.original_teacher_id
                WHERE ss.substitute_teacher_id = ? AND ss.status = 'ASSIGNED'
                ORDER BY ss.lesson_date DESC, ss.session ASC, ss.period_no ASC
                LIMIT 20
                """, viewer.getId());

        if (subs.isEmpty()) {
            return personalAnswer("Thầy/cô hiện chưa được phân công tiết dạy thay nào.", null, viewer);
        }

        LocalDate today = LocalDate.now(SCHOOL_ZONE);
        long upcoming = subs.stream()
                .filter(m -> {
                    Object d = m.get("lesson_date");
                    LocalDate ld = d instanceof java.sql.Date sd ? sd.toLocalDate()
                            : (d instanceof LocalDate l ? l : LocalDate.parse(String.valueOf(d).substring(0, 10)));
                    return !ld.isBefore(today);
                }).count();

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        sb.append("Danh sách tiết **dạy thay được phân công** của thầy/cô: tổng **").append(subs.size())
                .append(" tiết** (sắp tới từ hôm nay: **").append(upcoming).append(" tiết**):\n");
        for (Map<String, Object> m : subs) {
            String dateStr = AiTextUtils.formatVnDateObj(m.get("lesson_date"));
            String sessStr = "AFTERNOON".equals(m.get("session")) ? "Chiều" : "Sáng";
            String note = String.valueOf(m.get("note"));
            rows.add(List.of(
                    dateStr, sessStr, "Tiết " + m.get("period_no"),
                    String.valueOf(m.get("class_name")),
                    String.valueOf(m.get("subject_name")),
                    String.valueOf(m.get("original_teacher_name")),
                    note.isBlank() ? "—" : note));
            if (rows.size() <= 5) {
                sb.append("• Ngày **").append(dateStr).append("** (").append(sessStr).append(" Tiết ")
                        .append(m.get("period_no")).append("): Lớp **").append(m.get("class_name")).append("** — ")
                        .append(m.get("subject_name")).append(" (dạy thay GV ").append(m.get("original_teacher_name")).append(")\n");
            }
        }
        var table = new AiService.StructuredData(
                "TABLE", "Phân công dạy thay của giáo viên",
                List.of("Ngày", "Buổi", "Tiết", "Lớp", "Môn", "GV nghỉ phép", "Ghi chú"), rows, List.of());
        return personalAnswer(sb.toString().trim(), table, viewer);
    }

    private AiService.Answer answerHomeroomHealthAlerts(AcademicYear curYear, UserPrincipal viewer) {
        if (curYear == null) {
            return personalAnswer("Hiện chưa có năm học hiện hành.", null, viewer);
        }
        String curYearLabel = AiTextUtils.cleanAcademicDisplayName(curYear.getName());
        List<Map<String, Object>> homeroomClasses = jdbc.queryForList("""
                SELECT id, name
                FROM classes
                WHERE homeroom_teacher_id = ? AND academic_year_id = ?
                ORDER BY id ASC
                """, viewer.getId(), curYear.getId());
        if (homeroomClasses.isEmpty()) {
            return personalAnswer("Trong năm học **" + curYearLabel
                    + "**, thầy/cô không được phân công làm Giáo viên chủ nhiệm lớp nào để xem cảnh báo y tế lớp.", null, viewer);
        }
        long classId = ((Number) homeroomClasses.getFirst().get("id")).longValue();
        String className = String.valueOf(homeroomClasses.getFirst().get("name"));

        // BẢO MẬT Y TẾ M9: GVCN CHỈ được xem cảnh báo dị ứng (allergies), lưu ý chăm sóc (special_care_note) và liên hệ khẩn cấp;
        // TUYỆT ĐỐI không đọc nhóm máu, bệnh lý chi tiết, lịch sử khám hay lượt khám phòng y tế.
        List<Map<String, Object>> alerts = jdbc.queryForList("""
                SELECT st.student_code, u.full_name, hp.allergies, hp.special_care_note,
                       hp.emergency_contact_name, hp.emergency_contact_phone
                FROM enrollments e
                JOIN students st ON st.id = e.student_id
                JOIN users u ON u.id = st.id
                JOIN student_health_profiles hp ON hp.student_id = st.id
                WHERE e.class_id = ? AND e.status = 'STUDYING'
                  AND (NULLIF(trim(COALESCE(hp.allergies, '')), '') IS NOT NULL
                       OR NULLIF(trim(COALESCE(hp.special_care_note, '')), '') IS NOT NULL)
                ORDER BY st.student_code ASC
                """, classId);

        String privacyNote = "*(Chỉ hiển thị cảnh báo dị ứng và lưu ý chăm sóc an toàn cho GVCN; hồ sơ khám sức khỏe chi tiết do phòng Y tế quản lý bảo mật.)*";
        if (alerts.isEmpty()) {
            return personalAnswer("Lớp chủ nhiệm **" + className + "** hiện **không có học sinh nào** có cảnh báo dị ứng hoặc lưu ý chăm sóc y tế đặc biệt.\n" + privacyNote,
                    new AiService.StructuredData("METRICS", "Cảnh báo y tế lớp " + className, List.of(), List.of(), List.of(
                            new AiService.MetricItem("HS có cảnh báo dị ứng / chăm sóc", "0 HS", null))),
                    viewer);
        }

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        sb.append("Cảnh báo y tế an toàn Lớp chủ nhiệm **").append(className).append("** (**")
                .append(alerts.size()).append(" học sinh** cần lưu ý dị ứng / chăm sóc):\n");
        for (Map<String, Object> a : alerts) {
            String allergy = a.get("allergies") == null || String.valueOf(a.get("allergies")).isBlank() ? "—" : String.valueOf(a.get("allergies"));
            String care = a.get("special_care_note") == null || String.valueOf(a.get("special_care_note")).isBlank() ? "—" : String.valueOf(a.get("special_care_note"));
            String contact = a.get("emergency_contact_name") == null ? "—"
                    : (a.get("emergency_contact_name") + (a.get("emergency_contact_phone") != null ? " (" + a.get("emergency_contact_phone") + ")" : ""));
            rows.add(List.of(String.valueOf(a.get("student_code")), String.valueOf(a.get("full_name")), allergy, care, contact));
            if (rows.size() <= 6) {
                sb.append("• **").append(a.get("full_name")).append("** (`").append(a.get("student_code"))
                        .append("`) — Dị ứng: ").append(allergy).append(" | Lưu ý chăm sóc: ").append(care).append("\n");
            }
        }
        sb.append(privacyNote);
        var table = new AiService.StructuredData(
                "TABLE", "Cảnh báo dị ứng & lưu ý chăm sóc — Lớp " + className,
                List.of("Mã HS", "Họ và tên", "Dị ứng", "Lưu ý chăm sóc", "Liên hệ khẩn cấp"), rows, List.of());
        return personalAnswer(sb.toString(), table, viewer);
    }

    private AiService.Answer answerBghStaffLeavesAndCorrespondence(
            boolean asksLeaves, boolean asksCorr, UserPrincipal viewer) {
        StringBuilder sb = new StringBuilder();
        List<AiService.MetricItem> metrics = new ArrayList<>();
        List<List<String>> tableRows = new ArrayList<>();
        List<String> columns = List.of();
        String tableTitle = "Tổng hợp vận hành Ban Giám hiệu";

        if (asksLeaves) {
            Map<String, Object> lvCounts = jdbc.queryForMap("""
                    SELECT count(*) FILTER (WHERE status = 'PENDING') AS pending_cnt,
                           count(*) FILTER (WHERE status = 'APPROVED') AS approved_cnt,
                           count(*) FILTER (WHERE status = 'REJECTED') AS rejected_cnt
                    FROM staff_leave_requests
                    """);
            int pend = ((Number) lvCounts.get("pending_cnt")).intValue();
            int appr = ((Number) lvCounts.get("approved_cnt")).intValue();
            int rej = ((Number) lvCounts.get("rejected_cnt")).intValue();
            metrics.add(new AiService.MetricItem("Đơn nghỉ phép chờ duyệt", pend + " đơn", pend > 0 ? "Cần duyệt" : null));
            metrics.add(new AiService.MetricItem("Đã duyệt / Từ chối", appr + " / " + rej, null));

            sb.append("**Đơn nghỉ phép giáo viên / cán bộ:** hiện có **").append(pend)
                    .append(" đơn chờ duyệt** (Đã duyệt: **").append(appr).append("**, Từ chối: **").append(rej).append("**).\n");

            List<Map<String, Object>> pendingList = jdbc.queryForList("""
                    SELECT u.full_name AS teacher_name, COALESCE(d.name, '—') AS dept_name,
                           sl.leave_type, sl.from_date, sl.to_date, sl.session
                    FROM staff_leave_requests sl
                    JOIN users u ON u.id = sl.teacher_id
                    LEFT JOIN departments d ON d.id = sl.department_id
                    WHERE sl.status = 'PENDING'
                    ORDER BY sl.from_date ASC, sl.id ASC
                    LIMIT 10
                    """);
            if (!asksCorr && !pendingList.isEmpty()) {
                tableTitle = "Danh sách đơn nghỉ phép chờ duyệt";
                columns = List.of("Giáo viên / Cán bộ", "Tổ bộ môn", "Loại nghỉ", "Từ ngày", "Đến ngày", "Buổi");
                for (Map<String, Object> p : pendingList) {
                    String fDate = AiTextUtils.formatVnDateObj(p.get("from_date"));
                    String tDate = AiTextUtils.formatVnDateObj(p.get("to_date"));
                    tableRows.add(List.of(
                            String.valueOf(p.get("teacher_name")),
                            String.valueOf(p.get("dept_name")),
                            labelStaffLeaveType(String.valueOf(p.get("leave_type"))),
                            fDate, tDate,
                            labelLeaveSession(String.valueOf(p.get("session")))));
                    if (tableRows.size() <= 5) {
                        sb.append("• **").append(p.get("teacher_name")).append("** (").append(p.get("dept_name"))
                                .append("): ").append(labelStaffLeaveType(String.valueOf(p.get("leave_type"))))
                                .append(" từ **").append(fDate).append("** đến **").append(tDate).append("**\n");
                    }
                }
            }
        }

        if (asksCorr) {
            Map<String, Object> cCounts = jdbc.queryForMap("""
                    SELECT count(*) AS total_cnt,
                           count(*) FILTER (WHERE direction = 'DEN') AS den_cnt,
                           count(*) FILTER (WHERE direction = 'DI') AS di_cnt,
                           count(*) FILTER (WHERE status <> 'COMPLETED'
                               AND due_date IS NOT NULL
                               AND due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS overdue_cnt,
                           count(*) FILTER (WHERE status <> 'COMPLETED') AS open_cnt
                    FROM correspondence_documents
                    """);
            int total = ((Number) cCounts.get("total_cnt")).intValue();
            int overdue = ((Number) cCounts.get("overdue_cnt")).intValue();
            int open = ((Number) cCounts.get("open_cnt")).intValue();
            metrics.add(new AiService.MetricItem("Công văn quá hạn", overdue + " văn bản", overdue > 0 ? "Quá hạn" : null));
            metrics.add(new AiService.MetricItem("Đang xử lý / Tổng sổ", open + " / " + total, null));

            sb.append("**Sổ văn thư – Công văn quá hạn:** hiện có **").append(overdue)
                    .append(" công văn quá hạn chưa hoàn thành** (Tổng đang xử lý: **").append(open)
                    .append("** trên **").append(total).append("** văn bản).\n");

            List<Map<String, Object>> overdueList = jdbc.queryForList("""
                    SELECT cd.register_no, cd.direction, cd.agency, cd.summary, cd.due_date,
                           COALESCE(u.full_name, 'Chưa phân công') AS assignee_name
                    FROM correspondence_documents cd
                    LEFT JOIN users u ON u.id = cd.assignee_id
                    WHERE cd.status <> 'COMPLETED'
                      AND cd.due_date IS NOT NULL
                      AND cd.due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                    ORDER BY cd.due_date ASC, cd.id ASC
                    LIMIT 10
                    """);
            if (!asksLeaves && !overdueList.isEmpty()) {
                tableTitle = "Danh sách công văn quá hạn chưa hoàn thành";
                columns = List.of("Số vào sổ", "Loại", "Cơ quan", "Trích yếu", "Hạn xử lý", "Người phụ trách");
                for (Map<String, Object> d : overdueList) {
                    String dueStr = AiTextUtils.formatVnDateObj(d.get("due_date"));
                    String dirLabel = "DEN".equals(d.get("direction")) ? "Công văn đến" : "Công văn đi";
                    tableRows.add(List.of(
                            String.valueOf(d.get("register_no")),
                            dirLabel,
                            String.valueOf(d.get("agency")),
                            String.valueOf(d.get("summary")),
                            dueStr,
                            String.valueOf(d.get("assignee_name"))));
                    if (tableRows.size() <= 5) {
                        sb.append("• `").append(d.get("register_no")).append("` (").append(d.get("agency"))
                                .append("): ").append(d.get("summary")).append(" — hạn **").append(dueStr)
                                .append("** (Phụ trách: ").append(d.get("assignee_name")).append(")\n");
                    }
                }
            }
        }

        AiService.StructuredData data = !tableRows.isEmpty()
                ? new AiService.StructuredData("TABLE", tableTitle, columns, tableRows, List.of())
                : new AiService.StructuredData("METRICS", tableTitle, List.of(), List.of(), metrics);
        return personalAnswer(sb.toString().trim(), data, viewer);
    }

    private String resolveSubjectDisplayName(String subjectCode) {
        if (subjectCode == null || subjectCode.isBlank()) {
            return null;
        }
        List<String> names = jdbc.queryForList("SELECT name FROM subjects WHERE id = ?", String.class, subjectCode);
        return names.isEmpty() ? subjectCode : names.getFirst();
    }

    private static String formatVnd(long amount) {
        return String.format(Locale.US, "%,d đ", amount).replace(',', '.');
    }

    private static String formatTimeRange(Object startTime, Object endTime) {
        String s = startTime == null ? "" : String.valueOf(startTime);
        String e = endTime == null ? "" : String.valueOf(endTime);
        if (s.length() >= 5) s = s.substring(0, 5);
        if (e.length() >= 5) e = e.substring(0, 5);
        return s.isEmpty() ? "—" : (e.isEmpty() ? s : s + " - " + e);
    }

    private static String labelFeeStatus(String st) {
        return switch (st == null ? "" : st) {
            case "PAID" -> "Đã nộp đủ";
            case "PARTIAL" -> "Đã nộp một phần";
            case "OVERDUE" -> "Quá hạn";
            case "EXEMPT" -> "Được miễn";
            default -> "Chưa nộp";
        };
    }

    private static String labelFeeGroup(String g) {
        return switch (g == null ? "" : g) {
            case "TUITION" -> "Học phí (Miễn 0 đ)";
            case "INSURANCE" -> "BHYT";
            case "SHARED_SERVICE" -> "Dịch vụ dùng chung";
            case "VOLUNTARY" -> "Tự nguyện";
            default -> "Khoản thu khác";
        };
    }

    private static String labelParentMeetingStatus(String st) {
        return switch (st == null ? "" : st) {
            case "COMPLETED" -> "Đã hoàn thành";
            case "CANCELLED" -> "Đã hủy";
            default -> "Đã lên lịch";
        };
    }

    private static String labelRsvpStatus(String st) {
        if (st == null) return "Chưa phản hồi";
        return switch (st) {
            case "ATTENDING" -> "Tham dự";
            case "NOT_ATTENDING" -> "Báo vắng";
            case "DELEGATED" -> "Ủy quyền";
            default -> "Chưa phản hồi";
        };
    }

    private static String labelGraduationStatus(String st) {
        return switch (st == null ? "" : st) {
            case "REGISTERED" -> "Đã đăng ký";
            case "VERIFIED" -> "Đã xác nhận hồ sơ";
            case "RESULT_RECORDED" -> "Đã có kết quả thi";
            case "DECIDED" -> "Đã có quyết định xét tốt nghiệp";
            default -> "Chưa đăng ký";
        };
    }

    private static String labelStaffLeaveType(String t) {
        return switch (t == null ? "" : t) {
            case "SICK" -> "Nghỉ ốm";
            case "PERSONAL" -> "Nghỉ việc riêng";
            case "OFFICIAL_DUTY" -> "Công tác";
            case "MATERNITY" -> "Thai sản";
            default -> "Lý do khác";
        };
    }

    private static String labelLeaveSession(String s) {
        return switch (s == null ? "" : s) {
            case "MORNING" -> "Buổi sáng";
            case "AFTERNOON" -> "Buổi chiều";
            default -> "Cả ngày";
        };
    }

    private AiService.Answer answerTeacherProctoring(Term curTerm, UserPrincipal viewer) {
        if (curTerm == null) {
            return personalAnswer("Hiện chưa có học kỳ đang hoạt động để tra cứu lịch coi thi.", null, viewer);
        }
        List<Map<String, Object>> duties = jdbc.queryForList("""
                SELECT es.name AS session_name, sch.exam_date, sch.start_time, sch.end_time,
                       sch.grade, s.name AS subject_name, rm.name AS room_name, erp.proctor_slot
                FROM exam_room_proctors erp
                JOIN exam_rooms er ON er.id = erp.exam_room_id
                JOIN exam_schedules sch ON sch.id = er.schedule_id
                JOIN exam_sessions es ON es.id = er.session_id
                JOIN subjects s ON s.id = sch.subject_id
                JOIN rooms rm ON rm.id = er.room_id
                WHERE erp.teacher_id = ? AND es.term_id = ?
                ORDER BY sch.exam_date DESC, sch.start_time ASC
                LIMIT 20
                """, viewer.getId(), curTerm.getId());
        if (duties.isEmpty()) {
            return personalAnswer("Thầy/cô hiện chưa có phân công coi thi tập trung nào trong học kỳ này.", null, viewer);
        }
        List<List<String>> rows = new ArrayList<>();
        for (Map<String, Object> d : duties) {
            String dateStr = AiTextUtils.formatVnDateObj(d.get("exam_date"));
            String timeStr = String.valueOf(d.get("start_time")).substring(0, 5) + " - " + String.valueOf(d.get("end_time")).substring(0, 5);
            String roleStr = ((Number) d.get("proctor_slot")).intValue() == 1 ? "Giám thị 1" : "Giám thị 2";
            rows.add(List.of(String.valueOf(d.get("session_name")), dateStr, timeStr,
                    String.valueOf(d.get("room_name")), d.get("subject_name") + " (Khối " + d.get("grade") + ")", roleStr));
        }
        String msg = "Thầy/cô có **" + duties.size() + " ca coi thi tập trung** được phân công trong học kỳ hiện tại.";
        var table = new AiService.StructuredData(
                "TABLE", "Phân công coi thi tập trung của giáo viên",
                List.of("Kỳ thi", "Ngày thi", "Khung giờ", "Phòng thi", "Môn / Khối", "Vai trò"), rows, List.of());
        return personalAnswer(msg, table, viewer);
    }

    private AiService.Answer answerTeacherLessonLogs(Term curTerm, UserPrincipal viewer) {
        if (curTerm == null) {
            return personalAnswer("Hiện chưa có học kỳ đang hoạt động để tra cứu sổ đầu bài.", null, viewer);
        }
        Map<String, Object> counts = jdbc.queryForMap("""
                SELECT count(*) AS total_cnt,
                       count(*) FILTER (WHERE status = 'SIGNED') AS signed_cnt,
                       count(*) FILTER (WHERE status = 'RECORDED') AS recorded_cnt,
                       count(*) FILTER (WHERE status = 'PENDING') AS pending_cnt
                FROM lesson_logs
                WHERE term_id = ? AND COALESCE(actual_teacher_id, scheduled_teacher_id) = ?
                """, curTerm.getId(), viewer.getId());
        int total = ((Number) counts.get("total_cnt")).intValue();
        int signed = ((Number) counts.get("signed_cnt")).intValue();
        int recorded = ((Number) counts.get("recorded_cnt")).intValue();
        int pending = ((Number) counts.get("pending_cnt")).intValue();
        String msg = "Tổng hợp Sổ đầu bài điện tử của thầy/cô trong học kỳ hiện tại: tổng **" + total + " tiết**, đã ký **"
                + signed + " tiết**, đã ghi chưa ký **" + recorded + " tiết**, chưa ghi bài **" + pending + " tiết**.";
        var metrics = new AiService.StructuredData("METRICS", "Tiến độ Sổ đầu bài cá nhân", List.of(), List.of(), List.of(
                new AiService.MetricItem("Tổng số tiết", total + " tiết", null),
                new AiService.MetricItem("Đã ký sổ", signed + " tiết", null),
                new AiService.MetricItem("Đã ghi (chưa ký)", recorded + " tiết", null),
                new AiService.MetricItem("Chưa ghi bài", pending + " tiết", null)));
        return personalAnswer(msg, metrics, viewer);
    }

    // --- 1D. Thủ thư ---

    private AiService.Answer answerLibrarianOverview(UserPrincipal viewer) {
        recordPersonalReadAudit(viewer, "LIBRARY_DASHBOARD", null);
        Map<String, Object> dash = physicalLibrary.getAdminDashboard(viewer);
        int titles = ((Number) dash.get("totalTitles")).intValue();
        int copies = ((Number) dash.get("totalCopies")).intValue();
        int avail = ((Number) dash.get("availableCopies")).intValue();
        int borrowed = ((Number) dash.get("borrowedCopies")).intValue();
        int overdue = ((Number) dash.get("overdueLoansCount")).intValue();
        int pending = ((Number) dash.get("pendingRequestsCount")).intValue();
        int activeCards = ((Number) dash.get("activeCardsCount")).intValue();

        String msg = "Số liệu trực tiếp tại Quầy Thủ thư:\n"
                + "• Lượt mượn đang **quá hạn chưa trả**: **" + overdue + " lượt**\n"
                + "• Yêu cầu đăng ký mượn **đang chờ duyệt**: **" + pending + " yêu cầu**\n"
                + "• Kho sách giấy: **" + titles + " đầu sách** (**" + copies + " bản**, sẵn sàng **" + avail + "**, đang mượn **" + borrowed + "**)\n"
                + "• Số thẻ thư viện đang hoạt động: **" + activeCards + " thẻ**";

        var metrics = new AiService.StructuredData("METRICS", "Tổng hợp lưu thông Thư viện", List.of(), List.of(), List.of(
                new AiService.MetricItem("Sách quá hạn", overdue + " lượt", overdue > 0 ? "Cần nhắc trả" : null),
                new AiService.MetricItem("Yêu cầu chờ duyệt", pending + " yêu cầu", null),
                new AiService.MetricItem("Đầu sách / Tổng bản", titles + " / " + copies, null),
                new AiService.MetricItem("Bản sẵn sàng", avail + " bản", null),
                new AiService.MetricItem("Thẻ hoạt động", activeCards + " thẻ", null)));
        return personalAnswer(msg, metrics, viewer);
    }

    // --- Helpers ---

    private static boolean isContextDependentFollowUp(String norm) {
        if (norm.split("\\s+").length > 7) {
            return false;
        }
        boolean hasExplicitTopic = AiTextUtils.containsAny(norm,
                "thoi khoa bieu", "lich hoc", "lich day", "diem", "hoc ba", "chuyen can", "diem danh",
                "sach", "muon", "de on tap", "tuyen sinh", "quy dinh", "quy che", "thong tu",
                "noi quy", "thu vien", "dia chi", "thu tuc", "mot cua", "si so", "o lai lop", "luu ban");
        if (hasExplicitTopic) {
            return false;
        }
        return AiTextUtils.containsAny(norm,
                "the ngay mai", "con ngay mai", "ngay mai thi sao", "hom nay thi sao",
                "con mon", "the con", "vay con", "thi sao",
                "con thu hai", "con thu ba", "con thu tu", "con thu nam", "con thu sau", "con thu bay");
    }

    private static String enrichWithAnsweredTurn(String norm, AiService.SessionTurn answeredTurn) {
        boolean shortFollowUp = norm.split("\\s+").length <= 7
                && AiTextUtils.containsAny(norm, "con", "the con", "vay con", "thi sao", "ngay mai", "hom nay",
                "mon", "toan", "van", "anh", "ly", "hoa", "sinh", "su", "dia", "tin",
                "giua ki", "giua ky", "cuoi ki", "cuoi ky", "thuong xuyen", "tx", "gk", "ck",
                "thu hai", "thu ba", "thu tu", "thu nam", "thu sau", "thu bay");
        if (!shortFollowUp) {
            return norm;
        }
        String prevNorm = AiTextUtils.normalizeAscii(answeredTurn.question());
        String prevSubj = AiTextUtils.resolveSubjectId(prevNorm);
        boolean prevWasGrade = prevNorm.contains("diem")
                || AiTextUtils.containsAny(prevNorm, "giua ki", "giua ky", "cuoi ki", "cuoi ky", "thuong xuyen")
                || ("PERSONAL_DATA".equals(answeredTurn.answerMode()) && answeredTurn.answer() != null
                && AiTextUtils.normalizeAscii(answeredTurn.answer()).contains("diem"));
        if (prevWasGrade) {
            if (AiTextUtils.resolveSubjectId(norm) != null && !norm.contains("diem")) {
                return "diem " + norm;
            }
            if (AiTextUtils.containsAny(norm, "giua ki", "giua ky", "cuoi ki", "cuoi ky", "thuong xuyen", "tx", "gk", "ck")) {
                String subjWord = prevSubj != null ? subjectKeywordFor(prevSubj) : "";
                return ("diem " + subjWord + " " + norm).trim().replaceAll("\\s+", " ");
            }
        }
        if (AiTextUtils.containsAny(norm, "ngay mai", "hom nay", "thu hai", "thu ba", "thu tu", "thu nam", "thu sau", "thu bay")
                && (prevNorm.contains("thoi khoa bieu") || prevNorm.contains("hoc gi") || prevNorm.contains("hoc nhung mon")
                || prevNorm.contains("lich day") || prevNorm.contains("day tiet") || prevNorm.contains("tiet day"))) {
            return ((prevNorm.contains("lich day") || prevNorm.contains("day tiet") || prevNorm.contains("tiet day"))
                    ? "lich day " : "thoi khoa bieu ") + norm;
        }
        return norm;
    }

    private static String subjectKeywordFor(String subjectId) {
        return switch (subjectId) {
            case "TOAN" -> "mon toan";
            case "VAN" -> "mon van";
            case "ANH" -> "tieng anh";
            case "LY" -> "vat ly";
            case "HOA" -> "hoa hoc";
            case "SINH" -> "sinh hoc";
            case "SU" -> "lich su";
            case "DIA" -> "dia ly";
            case "TIN_HOC" -> "tin hoc";
            case "GDCD" -> "kinh te phap luat";
            case "CONG_NGHE" -> "cong nghe";
            case "QPAN" -> "quoc phong";
            case "THE_DUC" -> "the duc";
            default -> "";
        };
    }

    private static boolean isPersonalOrSchoolLiveIntent(String norm) {
        return AiTextUtils.containsAny(norm,
                "cua em", "cua toi", "cua con", "em hoc", "con toi", "lop chu nhiem", "lich day",
                "tiet day", "day tiet", "toi day", "day thay", "tiet day thay", "lich day thay",
                "lich coi thi", "ca coi thi", "coi thi", "so dau bai", "so bao danh", "phong thi", "lich thi",
                "khoan thu", "khoan nop", "phai nop", "da nop", "hoc phi", "cong no", "phieu thu",
                "hop phu huynh", "lich hop ph", "hop ph", "cau lac bo", "thi tot nghiep", "thi tn", "dang ky tot nghiep",
                "canh bao y te", "di ung", "luu y cham soc", "don nghi", "nghi phep", "cong van", "van thu",
                "sach em", "sach dang muon", "khi nao het han", "han tra", "nghi bao nhieu", "vang bao nhieu",
                "de on tap", "de duoc giao", "ti le chuyen can", "si so", "pho hoc luc", "pho ket qua", "so diem",
                "ke hoach to", "yeu cau cho duyet", "hom nay", "ngay mai", "hoc ba nam truoc", "hoc ba nam hoc truoc",
                "diem toan", "diem van", "diem anh", "diem ly", "diem hoa", "diem sinh", "diem su", "diem dia", "diem tin");
    }

    private boolean isPublicRegulationQuestion(String norm) {
        return isAbsenceLimitRegulationQuestion(norm) || AiTextUtils.containsAny(norm,
                "quy dinh", "quy che", "thong tu 22", "dieu le", "tuyen sinh", "dia chi", "lien he",
                "dieu kien", "cong thuc", "cach dang ky", "huong dan", "thu tuc", "mot cua");
    }

    private boolean isPureRegulationQuestion(String norm) {
        if (isAbsenceLimitRegulationQuestion(norm)
                && !AiTextUtils.containsAny(norm, "cua em", "cua toi", "cua con", "con toi")) {
            return true;
        }
        boolean hasRuleWord = AiTextUtils.containsAny(norm,
                "thong tu 22", "thong tu 15", "thong tu 89", "dieu 6", "dieu 7", "dieu 8", "dieu 9",
                "dieu 12", "dieu 13", "dieu 14", "dieu 15", "dieu 16",
                "dieu le", "si so toi da", "sinh hoat to chuyen mon",
                "cong thuc tinh", "dieu kien len lop", "dieu kien hoc sinh xuat sac",
                "dieu kien dat hoc sinh", "dieu kien xet danh hieu", "quy dinh muon", "thoi han muon",
                "noi quy", "quy che lam viec", "quy trinh tiep nhan", "ho so mot cua", "hanh chinh mot cua",
                "dia chi truong", "thong tin lien he", "tuyen sinh lop 10", "nhap diem thi bu", "thi bu lan 2");
        boolean hasSelfRef = AiTextUtils.containsAny(norm, "cua em", "cua toi", "cua con", "em dang", "lop em", "lop toi");
        return hasRuleWord && !hasSelfRef;
    }

    private static AiService.Answer authRequiredForPersonal() {
        return policyAnswer("AUTH_REQUIRED", true,
                "Thông tin cá nhân và dữ liệu nội bộ (điểm số, thời khóa biểu cá nhân, chuyên cần, mượn sách, số liệu quản trị) yêu cầu đăng nhập tài khoản. Vui lòng đăng nhập tại `/login` để trợ lý tra cứu đúng phạm vi quyền của bạn.",
                AiTextUtils.profileFor(null).suggestions());
    }

    private static AiService.Answer clarifyAnswer(UserPrincipal viewer) {
        AiTextUtils.RoleProfile prof = AiTextUtils.profileFor(viewer);
        return policyAnswer("CLARIFY", true,
                "Mình chưa rõ nội dung bạn muốn hỏi tiếp theo (ví dụ thời khóa biểu, điểm số hay chuyên cần). Với vai trò **"
                        + prof.roleLabel() + "**, bạn vui lòng nêu rõ chủ đề hoặc chọn một câu gợi ý bên dưới:",
                prof.suggestions());
    }

    private AiService.Answer personalAnswer(String text, AiService.StructuredData structuredData, UserPrincipal viewer) {
        return new AiService.Answer(
                viewer == null ? null : UUID.randomUUID(),
                text,
                List.of(),
                false,
                false,
                "ANSWERED",
                "PERSONAL_DATA",
                "school-ai-v2",
                1,
                false,
                null,
                AiTextUtils.DISCLAIMER,
                structuredData,
                AiTextUtils.profileFor(viewer).suggestions().stream().limit(3).toList());
    }

    private AiService.Answer forbiddenScopeAnswer(UserPrincipal viewer) {
        return policyAnswer("FORBIDDEN_SCOPE", true,
                "Xin lỗi, bạn không có quyền xem điểm số, chuyên cần, mượn sách hay hồ sơ cá nhân của người khác hoặc ngoài phạm vi lớp/môn được phân công. Trợ lý chỉ dùng dữ liệu bạn được phép xem.",
                AiTextUtils.profileFor(viewer).suggestions());
    }

    private static AiService.Answer policyAnswer(String status, boolean refused, String text, List<String> suggestions) {
        return new AiService.Answer(
                null, text, List.of(), refused, false, status, "POLICY", "school-ai-v2",
                0, false, null, AiTextUtils.DISCLAIMER, null, suggestions);
    }

    private int OptionalInt(String sql, Object... args) {
        Integer v = jdbc.queryForObject(sql, Integer.class, args);
        return v == null ? 0 : v;
    }

    private void recordPersonalReadAudit(UserPrincipal actor, String dataType, Long studentId) {
        if (audit != null && actor != null && actor.getId() != null) {
            String resId = studentId != null ? studentId.toString() : actor.getId().toString();
            String payload = "{\"dataType\":\"" + dataType + "\",\"studentId\":" + (studentId == null ? "null" : studentId) + "}";
            audit.record(actor.getId().toString(), null, "AI_PERSONAL_DATA_READ", dataType, resId, null, null, payload, "SUCCESS");
        }
    }

    private void recordDeniedAudit(UserPrincipal actor, String reason, Long studentId) {
        if (audit != null && actor != null && actor.getId() != null) {
            String resId = studentId != null ? studentId.toString() : reason;
            String payload = "{\"reason\":\"" + reason + "\",\"studentId\":" + (studentId == null ? "null" : studentId) + "}";
            audit.record(actor.getId().toString(), null, "AI_PERSONAL_DENIED", "AI_ASSISTANT", resId, null, null, payload, "DENIED");
        }
    }

    private static String formatLibraryCardStatus(String rawStatus, String formattedExpDate) {
        boolean hasDate = formattedExpDate != null && !formattedExpDate.equals("—");
        return switch (rawStatus == null ? "" : rawStatus) {
            case "EXPIRED" -> hasDate ? ("Hết hạn ngày " + formattedExpDate) : "Đã hết hạn";
            case "ACTIVE" -> hasDate ? ("Đang hoạt động, hạn ngày " + formattedExpDate) : "Đang hoạt động";
            case "LOCKED", "SUSPENDED", "BLOCKED" -> hasDate ? ("Tạm khóa, hạn ngày " + formattedExpDate) : "Tạm khóa";
            case "LOST" -> "Đã báo mất";
            default -> hasDate ? ("Hạn ngày " + formattedExpDate) : "Đang sử dụng";
        };
    }

    private static String labelDeptPlanStatus(String st) {
        return switch (st == null ? "" : st) {
            case "SUBMITTED" -> "Chờ duyệt";
            case "APPROVED" -> "Đã phê duyệt";
            case "DRAFT" -> "Bản nháp";
            case "REJECTED" -> "Cần chỉnh sửa";
            case "COMPLETED" -> "Đã hoàn thành";
            default -> "Đang thực hiện";
        };
    }

    private static String formatTermAvgOrComment(String mode, SubjectTermEntryDto entry) {
        if (entry == null) return "Chưa công bố";
        if ("COMMENT".equals(mode)) {
            return entry.commentValue() == null ? "Chưa công bố" : labelComment(entry.commentValue());
        }
        return entry.average() == null ? "Chưa tổng kết" : entry.average().toPlainString();
    }

    private static String labelComment(String c) {
        if ("DAT".equals(c)) return "Đạt";
        if ("CHUA_DAT".equals(c)) return "Chưa đạt";
        return "—";
    }

    private static String labelLevel(String lv) {
        if (lv == null) return "—";
        return switch (lv) {
            case "TOT" -> "Tốt";
            case "KHA" -> "Khá";
            case "DAT" -> "Đạt";
            case "CHUA_DAT" -> "Chưa đạt";
            default -> lv;
        };
    }

    private static String labelAward(String t) {
        if (t == null || t.isBlank()) return "Không";
        return switch (t) {
            case "HS_XUAT_SAC" -> "Học sinh Xuất sắc";
            case "HS_GIOI" -> "Học sinh Giỏi";
            default -> t;
        };
    }

    private static String labelPromotion(String p) {
        if (p == null) return "—";
        return switch (p) {
            case "LEN_LOP" -> "Được lên lớp";
            case "REN_LUYEN_HE" -> "Rèn luyện trong hè";
            case "KIEM_TRA_LAI" -> "Kiểm tra, đánh giá lại trong hè";
            case "REN_LUYEN_HE_VA_KIEM_TRA_LAI" -> "Rèn luyện và kiểm tra lại trong hè";
            case "O_LAI" -> "Không được lên lớp";
            default -> p;
        };
    }

    private static String labelAttendanceStatus(String st) {
        return switch (st == null ? "" : st) {
            case "EXCUSED_ABSENCE" -> "Vắng có phép";
            case "UNEXCUSED_ABSENCE" -> "Vắng không phép";
            case "LATE" -> "Đi trễ";
            case "PRESENT" -> "Có mặt";
            default -> "Đã ghi nhận";
        };
    }

    private static String labelGradebookStatus(String st) {
        return switch (st == null ? "" : st) {
            case "PUBLISHED" -> "Đã công bố";
            case "LOCKED" -> "Đã khóa sổ";
            case "OPEN" -> "Đang mở nhập";
            case "UNINITIALIZED" -> "Chưa khởi tạo";
            default -> "Đang cập nhật";
        };
    }
}
