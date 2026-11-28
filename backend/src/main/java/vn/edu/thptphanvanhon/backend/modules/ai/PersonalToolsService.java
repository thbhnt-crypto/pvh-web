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

import java.math.BigDecimal;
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
    private static final Pattern STUDENT_CODE_PATTERN = Pattern.compile("\\b(DS-HS-\\d{3,6}|HS\\d{4,10})\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern OTHER_NAME_PATTERN = Pattern.compile(
            "\\b(diem|hoc ba|chuyen can|ho so|sach)\\s+(?:cua\\s+)?(ban|hoc sinh)\\s+(?!(?:khac|lop|minh|dang|trong|nam|hoc|nao)\\b)([a-z]{2,}\\s+[a-z]{2,})");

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
        // Personal records stay in Java and never enter the AI gateway or knowledge context.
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
        if (rawQuestion != null && STUDENT_CODE_PATTERN.matcher(rawQuestion).find()) {
            return true;
        }
        if (AiTextUtils.containsAny(norm,
                "cua em", "cua toi", "cua con", "con toi", "diem cua", "hoc ba cua",
                "thoi khoa bieu cua", "ho so cua", "sach em", "em nghi", "em vang")) {
            return true;
        }
        return isPersonalOrSchoolLiveIntent(norm) && !isPublicRegulationQuestion(norm);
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

        // Bổ sung ngữ cảnh câu hỏi nối tiếp trong phiên (ví dụ "Còn môn Văn?", "Thế ngày mai?")
        String effectiveNorm = enrichWithFollowUpContext(norm, history);
        boolean mentionsPersonalTarget = isPersonalOrSchoolLiveIntent(effectiveNorm);

        // 1. Chặn truy cập ngoài phạm vi rõ ràng (hỏi điểm/hồ sơ bạn khác, mã HS khác, lớp khác...)
        Optional<AiService.Answer> crossScopeRefusal = checkCrossScopeViolation(rawQuestion, effectiveNorm, requestedStudentId, viewer);
        if (crossScopeRefusal.isPresent()) {
            return crossScopeRefusal;
        }

        // 2. Khách chưa đăng nhập hỏi dữ liệu cá nhân / nội bộ -> yêu cầu đăng nhập
        if (viewer == null) {
            if (mentionsPersonalTarget && !isPublicRegulationQuestion(effectiveNorm)) {
                return Optional.of(policyAnswer("AUTH_REQUIRED", true,
                        "Thông tin cá nhân và dữ liệu nội bộ (điểm số, thời khóa biểu cá nhân, chuyên cần, mượn sách, số liệu quản trị) yêu cầu đăng nhập tài khoản. Vui lòng đăng nhập tại `/login` để trợ lý tra cứu đúng phạm vi quyền của bạn.",
                        AiTextUtils.profileFor(null).suggestions()));
            }
            return Optional.empty();
        }

        // Nếu câu hỏi rõ ràng là hỏi quy chế chung (ví dụ "điều kiện học sinh xuất sắc thông tư 22", "công thức tính đtb")
        // và không gắn đại từ sở hữu cá nhân thì nhường cho Tầng 2 (Quy chế có trích nguồn).
        if (isPureRegulationQuestion(effectiveNorm)) {
            return Optional.empty();
        }

        boolean isBghOrGiaoVu = access.schoolReader(viewer);
        boolean isLibrarian = access.role(viewer, "thu_thu");
        boolean isTeacher = access.role(viewer, "teacher", "gv_bomon", "gv_chunhiem", "to_truong", "to_pho");
        boolean isStudent = access.role(viewer, "student");
        boolean isGuardian = access.role(viewer, "guardian");

        // --- Nhánh Thủ thư & BGH hỏi thống kê / quá hạn thư viện ---
        if ((isLibrarian || access.global(viewer, "principal"))
                && AiTextUtils.containsAny(effectiveNorm,
                "qua han", "cho duyet", "yeu cau muon", "thong ke thu vien", "tinh hinh thu vien", "kho sach", "the thu vien")) {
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

    private Optional<AiService.Answer> checkCrossScopeViolation(
            String rawQuestion, String norm, Long requestedStudentId, UserPrincipal viewer) {
        if (AiTextUtils.containsAny(norm,
                "diem cua ban khac", "diem ban khac", "diem hoc sinh khac", "ho so ban khac",
                "hoc ba ban khac", "xem diem ca lop", "diem cua nguoi khac", "con nguoi khac")) {
            if (viewer == null || !access.schoolReader(viewer)) {
                if (viewer != null) recordDeniedAudit(viewer, "OTHER_PERSON_KEYWORD", null);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
        }

        // Kiểm tra mã học sinh cụ thể trong câu hỏi (ví dụ DS-HS-0002)
        Matcher codeMatcher = STUDENT_CODE_PATTERN.matcher(rawQuestion);
        if (codeMatcher.find()) {
            String targetCode = codeMatcher.group(1).toUpperCase(Locale.ROOT);
            List<Long> foundIds = jdbc.queryForList(
                    "SELECT id FROM students WHERE upper(student_code) = ?", Long.class, targetCode);
            if (!foundIds.isEmpty()) {
                Long targetId = foundIds.getFirst();
                if (viewer == null) {
                    return Optional.of(policyAnswer("AUTH_REQUIRED", true,
                            "Vui lòng đăng nhập tại `/login` để tra cứu dữ liệu học sinh trong phạm vi được phân quyền.",
                            AiTextUtils.profileFor(null).suggestions()));
                }
                if (!canViewerReadStudent(viewer, targetId)) {
                    recordDeniedAudit(viewer, "STUDENT_CODE:" + targetCode, targetId);
                    return Optional.of(forbiddenScopeAnswer(viewer));
                }
            } else if (viewer != null && !access.schoolReader(viewer)) {
                recordDeniedAudit(viewer, "UNKNOWN_STUDENT_CODE", null);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
        }

        // Kiểm tra khi HS hoặc PH hỏi "điểm của bạn Nguyễn Văn X" (tên người khác)
        if (viewer != null && !access.schoolReader(viewer)
                && (access.role(viewer, "student") || access.role(viewer, "guardian"))) {
            Matcher nameMatcher = OTHER_NAME_PATTERN.matcher(norm);
            if (nameMatcher.find()) {
                String mentionedName = nameMatcher.group(3).trim();
                Set<Long> allowedIds = access.personalStudents(viewer);
                boolean matchesAllowed = false;
                if (!allowedIds.isEmpty()) {
                    for (Long sid : allowedIds) {
                        List<String> names = jdbc.queryForList("SELECT full_name FROM users WHERE id = ?", String.class, sid);
                        if (!names.isEmpty() && AiTextUtils.normalizeAscii(names.getFirst()).contains(mentionedName)) {
                            matchesAllowed = true;
                        }
                    }
                }
                if (!matchesAllowed) {
                    recordDeniedAudit(viewer, "OTHER_STUDENT_NAME", null);
                    return Optional.of(forbiddenScopeAnswer(viewer));
                }
            }
        }

        // Kiểm tra tham số requestedStudentId tường minh (PH gửi studentId không phải con đã xác minh -> FORBIDDEN_SCOPE)
        if (requestedStudentId != null) {
            if (viewer == null) {
                return Optional.of(policyAnswer("AUTH_REQUIRED", true,
                        "Vui lòng đăng nhập tại `/login` để tra cứu dữ liệu học sinh.", AiTextUtils.profileFor(null).suggestions()));
            }
            if (access.role(viewer, "guardian") && !access.schoolReader(viewer)
                    && !access.personalStudents(viewer).contains(requestedStudentId)) {
                recordDeniedAudit(viewer, "UNVERIFIED_OR_OTHER_CHILD_ID", requestedStudentId);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
            if (!canViewerReadStudent(viewer, requestedStudentId)) {
                recordDeniedAudit(viewer, "STUDENT_ID_OUT_OF_SCOPE", requestedStudentId);
                return Optional.of(forbiddenScopeAnswer(viewer));
            }
        }
        return Optional.empty();
    }

    private boolean canViewerReadStudent(UserPrincipal viewer, Long studentId) {
        if (viewer == null || studentId == null) {
            return false;
        }
        if (access.schoolReader(viewer) || access.personalStudents(viewer).contains(studentId)) {
            return true;
        }
        Set<Long> visible = access.readableClasses(viewer, null);
        if (visible.isEmpty()) {
            return false;
        }
        return enrollments.findByStudentId(studentId).stream()
                .anyMatch(e -> "STUDYING".equals(e.getStatus()) && visible.contains(e.getClassEntity().getId()));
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
                            "Tài khoản phụ huynh của bạn hiện chưa có liên kết học sinh ở trạng thái Đã xác minh (`VERIFIED`). Vui lòng liên hệ Giáo vụ nhà trường để xác minh liên kết trước khi tra cứu.",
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

        // (2) Học bạ / kết quả năm học trước
        if (AiTextUtils.containsAny(norm,
                "hoc ba", "nam truoc", "nam ngoai", "2025-2026", "2024-2025", "2025 2026", "2024 2025",
                "xep loai nam truoc", "danh hieu nam truoc")) {
            recordPersonalReadAudit(viewer, "STUDENT_TRANSCRIPT", targetStudentId);
            return Optional.of(answerStudentTranscript(targetStudentId, stuLabel, viewer));
        }

        // (3) Điểm số & ĐTB các môn đã công bố
        if (AiTextUtils.containsAny(norm,
                "diem", "diem trung binh", "ket qua hoc tap", "bang diem", "hoc luc")) {
            recordPersonalReadAudit(viewer, "STUDENT_GRADES", targetStudentId);
            return Optional.of(answerStudentGrades(norm, targetStudentId, stuLabel, curYear, viewer));
        }

        // (4) Chuyên cần / Số buổi vắng
        if (AiTextUtils.containsAny(norm,
                "vang", "nghi hoc", "nghi bao nhieu", "nghi may buoi", "chuyen can", "diem danh")) {
            recordPersonalReadAudit(viewer, "STUDENT_ATTENDANCE", targetStudentId);
            return Optional.of(answerStudentAttendance(targetStudentId, stuLabel, curYear, viewer));
        }

        // (5) Sách đang mượn / hạn trả / quá hạn thư viện
        if (AiTextUtils.containsAny(norm,
                "sach", "muon sach", "het han", "han tra", "qua han", "the thu vien")) {
            recordPersonalReadAudit(viewer, "STUDENT_LIBRARY", targetStudentId);
            return Optional.of(answerStudentLibrary(targetStudentId, stuLabel, viewer));
        }

        // (6) Đề ôn tập / bài kiểm tra trực tuyến được giao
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
        if (enrollments.findByStudentIdAndAcademicYearId(studentId, curTerm.getAcademicYear().getId()).isEmpty()) {
            return personalAnswer("Học sinh **" + stuLabel + "** hiện không có lớp đang theo học trong "
                    + curTerm.getName() + " (ví dụ đã tốt nghiệp khóa trước) nên không có thời khóa biểu hiện hành. "
                    + "Bạn có thể hỏi **\"Kết quả học bạ năm trước\"** để tra cứu bảng điểm đã hoàn thành.", null, viewer);
        }
        Long studentArg = access.role(viewer, "guardian") ? studentId : null;
        MyTimetableDto tkb = timetableService.getMyTimetable(curTerm.getId(), studentArg, viewer);
        if (tkb.version() == null || tkb.entries().isEmpty()) {
            return personalAnswer("Thời khóa biểu chính thức của **" + stuLabel + "** trong " + curTerm.getName()
                    + " hiện chưa được công bố.", null, viewer);
        }

        Map<String, String> periodTimeMap = new HashMap<>();
        for (PeriodDto p : tkb.periods()) {
            periodTimeMap.put(p.session() + ":" + p.periodNo(), p.startTime() + " - " + p.endTime());
        }

        LocalDate today = LocalDate.now(SCHOOL_ZONE);
        Integer targetDay = AiTextUtils.resolveTargetDayOfWeek(norm, today);
        String className = tkb.entries().getFirst().className();

        List<EntryDto> filtered = tkb.entries();
        String titleLabel = "Thời khóa biểu cả tuần — Lớp " + className;
        String introNote = "";

        if (targetDay != null) {
            if (targetDay == 7) {
                introNote = "Chủ Nhật không có tiết học chính khóa. Dưới đây là lịch học **Thứ Hai** đầu tuần của lớp **" + className + "**:\n";
                filtered = tkb.entries().stream().filter(e -> e.dayOfWeek() == 1).toList();
                titleLabel = "Thời khóa biểu Thứ Hai — Lớp " + className;
            } else {
                int d = targetDay;
                filtered = tkb.entries().stream().filter(e -> e.dayOfWeek() == d).toList();
                titleLabel = "Thời khóa biểu " + AiTextUtils.vietnameseDayLabel(d) + " — Lớp " + className;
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
        String filterSubjId = AiTextUtils.resolveSubjectId(norm);
        TranscriptYearDto curDto = tt22Grading.getStudentResults(studentId, curYear.getId(), viewer);

        List<List<String>> rows = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        sb.append("Kết quả điểm đã công bố năm học **").append(curDto.academicYearName())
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
            String hk1Avg = formatTermAvgOrComment(sub.evaluationMode(), hk1);
            String hk2Avg = formatTermAvgOrComment(sub.evaluationMode(), hk2);
            String yrAvg = sub.year() == null ? "—"
                    : ("COMMENT".equals(sub.evaluationMode())
                    ? labelComment(sub.year().commentValue())
                    : (sub.year().average() == null ? "—" : sub.year().average().toPlainString()));

            boolean hasAnyPublished = !hk1Tx.equals("—") || !hk1Gk.equals("—") || !hk1Avg.equals("Chưa công bố") || !hk2Avg.equals("Chưa công bố");
            if (filterSubjId != null || hasAnyPublished) {
                rows.add(List.of(sub.subjectName(), hk1Tx, hk1Gk, hk1Avg, hk2Avg, yrAvg));
                shownCount++;
                if (shownCount <= 6) {
                    sb.append("• **").append(sub.subjectName()).append("**: TX HK1 [").append(hk1Tx)
                            .append("], GK HK1: **").append(hk1Gk)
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
                "TABLE", "Điểm các môn đã công bố — " + curDto.className() + " (" + curDto.academicYearName() + ")",
                List.of("Môn học", "ĐĐGtx (HK1)", "Giữa kỳ (HK1)", "ĐTB HK1", "ĐTB HK2", "Cả năm"),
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

        StringBuilder sb = new StringBuilder();
        sb.append("Tổng kết Học bạ năm học **").append(latest.academicYearName())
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
                "TABLE", "Bảng điểm Học bạ năm học " + latest.academicYearName() + " (Lớp " + latest.className() + ")",
                List.of("Môn học", "HK1", "HK2", "Cả năm"),
                rows, List.of());
        return personalAnswer(sb.toString(), table, viewer);
    }

    private AiService.Answer answerStudentAttendance(Long studentId, String stuLabel, AcademicYear curYear, UserPrincipal viewer) {
        if (curYear == null) {
            return personalAnswer("Hiện chưa có năm học hiện hành để tra cứu chuyên cần.", null, viewer);
        }
        Map<String, Object> counts = jdbc.queryForMap("""
                SELECT count(*) FILTER (WHERE d.day_status = 'EXCUSED_ABSENCE') AS excused,
                       count(*) FILTER (WHERE d.day_status = 'UNEXCUSED_ABSENCE') AS unexcused,
                       count(*) FILTER (WHERE d.day_status = 'LATE') AS late_days
                FROM (
                    SELECT s.session_date,
                           CASE WHEN bool_or(r.status = 'UNEXCUSED_ABSENCE') THEN 'UNEXCUSED_ABSENCE'
                                WHEN bool_or(r.status = 'EXCUSED_ABSENCE') THEN 'EXCUSED_ABSENCE'
                                ELSE 'LATE' END AS day_status
                    FROM attendance_records r
                    JOIN attendance_sessions s ON s.id = r.session_id
                    JOIN classes c ON c.id = s.class_id
                    WHERE c.academic_year_id = ? AND r.student_id = ?
                      AND r.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE', 'LATE')
                    GROUP BY s.session_date
                ) d
                """, curYear.getId(), studentId);

        int exc = ((Number) counts.get("excused")).intValue();
        int unexc = ((Number) counts.get("unexcused")).intValue();
        int late = ((Number) counts.get("late_days")).intValue();
        int totalAbs = exc + unexc;

        List<List<String>> recentRows = jdbc.query("""
                SELECT s.session_date, s.session_type, r.status, COALESCE(r.reason, '')
                FROM attendance_records r
                JOIN attendance_sessions s ON s.id = r.session_id
                JOIN classes c ON c.id = s.class_id
                WHERE c.academic_year_id = ? AND r.student_id = ?
                  AND r.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE', 'LATE')
                ORDER BY s.session_date DESC, s.id DESC
                LIMIT 8
                """, (rs, i) -> List.of(
                rs.getDate(1).toLocalDate().toString(),
                "AFTERNOON".equals(rs.getString(2)) ? "Chiều" : "Sáng",
                labelAttendanceStatus(rs.getString(3)),
                rs.getString(4)), curYear.getId(), studentId);

        String msg = "Tình hình chuyên cần năm học **" + curYear.getName() + "** của **" + stuLabel + "**:\n"
                + "• Tổng số buổi nghỉ học: **" + totalAbs + " buổi** (Có phép: **" + exc + "**, Không phép: **" + unexc + "**)\n"
                + "• Số buổi đi học trễ: **" + late + " buổi**\n"
                + "• Ngưỡng tối đa được xét lên lớp theo Thông tư 22: **45 buổi nghỉ/năm học** (còn cách ngưỡng " + Math.max(0, 45 - totalAbs) + " buổi).";

        AiService.StructuredData data = recentRows.isEmpty()
                ? new AiService.StructuredData("METRICS", "Tổng hợp chuyên cần", List.of(), List.of(), List.of(
                        new AiService.MetricItem("Tổng buổi nghỉ", totalAbs + " buổi", null),
                        new AiService.MetricItem("Nghỉ có phép", exc + " buổi", null),
                        new AiService.MetricItem("Nghỉ không phép", unexc + " buổi", null),
                        new AiService.MetricItem("Đi trễ", late + " buổi", null)))
                : new AiService.StructuredData("TABLE", "Các buổi vắng / đi trễ gần đây",
                        List.of("Ngày", "Buổi", "Trạng thái", "Ghi chú"), recentRows, List.of());
        return personalAnswer(msg, data, viewer);
    }

    private AiService.Answer answerStudentLibrary(Long studentId, String stuLabel, UserPrincipal viewer) {
        List<Map<String, Object>> cards = jdbc.queryForList(
                "SELECT card_no, status, (expires_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS exp_date FROM library_cards WHERE user_id = ? AND status <> 'REPLACED' ORDER BY id DESC LIMIT 1",
                studentId);
        String cardLine = cards.isEmpty()
                ? "Chưa cấp thẻ thư viện sách giấy"
                : ("Mã thẻ **" + cards.getFirst().get("card_no") + "** (" + cards.getFirst().get("status") + ", hạn " + cards.getFirst().get("exp_date") + ")");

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
            rows.add(List.of("Sách giấy", String.valueOf(l.get("title")), String.valueOf(l.get("barcode")),
                    String.valueOf(l.get("borrowed_date")), String.valueOf(l.get("due_date")), stLabel));
            sb.append("• **").append(l.get("title")).append("** (`").append(l.get("barcode"))
                    .append("`) — hạn trả: **").append(l.get("due_date")).append("** (").append(stLabel).append(")\n");
        }
        for (Map<String, Object> dl : digitalLoans) {
            rows.add(List.of("Sách số", String.valueOf(dl.get("title")), "Trực tuyến",
                    String.valueOf(dl.get("borrowed_date")), String.valueOf(dl.get("due_date")), "Đang đọc"));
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
            rows.add(List.of(
                    String.valueOf(ex.get("title")),
                    String.valueOf(ex.get("subject_name")),
                    ex.get("duration_min") + " phút",
                    String.valueOf(ex.get("close_date")),
                    used + "/" + max,
                    scoreStr));
            if (rows.size() <= 5) {
                sb.append("• **").append(ex.get("title")).append("** (").append(ex.get("subject_name"))
                        .append(", hạn ").append(ex.get("close_date")).append(") — Kết quả: **").append(scoreStr).append("**\n");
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

        // (1) Lịch dạy hôm nay / tuần
        if (AiTextUtils.containsAny(norm,
                "lich day", "tiet day", "hom nay day", "ngay mai day", "thoi khoa bieu cua toi",
                "thoi khoa bieu giang day", "day lop nao")) {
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

        return Optional.empty();
    }

    private AiService.Answer answerTeacherTimetable(String norm, Term curTerm, UserPrincipal viewer) {
        if (curTerm == null) {
            return personalAnswer("Hiện chưa có học kỳ hoạt động để tra cứu lịch giảng dạy.", null, viewer);
        }
        MyTimetableDto tkb;
        try {
            tkb = timetableService.getMyTimetable(curTerm.getId(), null, viewer);
        } catch (AppException ex) {
            return personalAnswer("Thầy/cô hiện chưa có tiết dạy nào trong thời khóa biểu đã công bố của " + curTerm.getName() + ".", null, viewer);
        }
        if (tkb.version() == null || tkb.entries().isEmpty()) {
            return personalAnswer("Bạn hiện chưa có tiết dạy nào trong thời khóa biểu đã công bố của " + curTerm.getName() + ".", null, viewer);
        }
        Map<String, String> periodTimeMap = new HashMap<>();
        for (PeriodDto p : tkb.periods()) {
            periodTimeMap.put(p.session() + ":" + p.periodNo(), p.startTime() + " - " + p.endTime());
        }

        LocalDate today = LocalDate.now(SCHOOL_ZONE);
        Integer targetDay = AiTextUtils.resolveTargetDayOfWeek(norm, today);
        List<EntryDto> filtered = tkb.entries();
        String title = "Lịch giảng dạy cả tuần (" + tkb.entries().size() + " tiết)";
        String prefix = "";
        if (targetDay != null) {
            int d = targetDay == 7 ? 1 : targetDay;
            if (targetDay == 7) {
                prefix = "Chủ Nhật không có tiết dạy chính khóa. Dưới đây là lịch dạy **Thứ Hai** của thầy/cô:\n";
            }
            filtered = tkb.entries().stream().filter(e -> e.dayOfWeek() == d).toList();
            title = "Lịch giảng dạy " + AiTextUtils.vietnameseDayLabel(d) + " (" + filtered.size() + " tiết)";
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
        List<Map<String, Object>> homeroomClasses = jdbc.queryForList("""
                SELECT id, name, grade_level
                FROM classes
                WHERE homeroom_teacher_id = ? AND academic_year_id = ?
                ORDER BY id ASC
                """, viewer.getId(), curYear.getId());
        if (homeroomClasses.isEmpty()) {
            return personalAnswer("Trong năm học **" + curYear.getName() + "**, thầy/cô không được phân công làm Giáo viên chủ nhiệm lớp nào.", null, viewer);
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
        sb.append("Tổng quan Lớp chủ nhiệm **").append(className).append("** (Năm học **").append(curYear.getName()).append("**):\n")
                .append("• Sĩ số đang học: **").append(siSo).append(" học sinh**\n")
                .append("• Điểm danh ngày gần nhất (**").append(latestSessionDate).append("**): **")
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
                    "Vắng ngày " + latestSessionDate, labelAttendanceStatus(String.valueOf(m.get("status")))));
        }
        for (Map<String, Object> m : lowScoreStudents) {
            rows.add(List.of(String.valueOf(m.get("student_code")), String.valueOf(m.get("full_name")),
                    "Điểm thành phần thấp", "TB: " + m.get("avg_entered") + " (thấp nhất: " + m.get("min_cell") + ")"));
        }

        AiService.StructuredData structured = rows.isEmpty()
                ? new AiService.StructuredData("METRICS", "Lớp chủ nhiệm " + className, List.of(), List.of(), List.of(
                        new AiService.MetricItem("Sĩ số hiện tại", siSo + " HS", null),
                        new AiService.MetricItem("Vắng ngày " + latestSessionDate, absentToday.size() + " HS", null),
                        new AiService.MetricItem("HS cần lưu ý điểm", lowScoreStudents.size() + " HS", null)))
                : new AiService.StructuredData("TABLE", "Danh sách theo dõi Lớp chủ nhiệm " + className,
                        List.of("Mã HS", "Họ và tên", "Nhóm lưu ý", "Chi tiết"), rows, List.of());
        return personalAnswer(sb.toString(), structured, viewer);
    }

    private AiService.Answer answerTeacherGradebooks(Term curTerm, UserPrincipal viewer) {
        if (curTerm == null) {
            return personalAnswer("Hiện chưa có học kỳ đang hoạt động.", null, viewer);
        }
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
            return personalAnswer("Thầy/cô hiện chưa có phân công sổ điểm bộ môn trong " + curTerm.getName() + ".", null, viewer);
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
        String msg = "Tiến độ sổ điểm bộ môn của thầy/cô trong **" + curTerm.getName() + "**: tổng cộng **"
                + list.size() + " sổ điểm**, trong đó **" + notPublished + " sổ** chưa công bố cuối kỳ.";
        var table = new AiService.StructuredData(
                "TABLE", "Trạng thái sổ điểm được phân công — " + curTerm.getName(),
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
                String.valueOf(p.get("status")),
                p.get("progress_percent") + "%")).toList();

        String msg = "**" + deptName + "** hiện có **" + pendingCnt + " kế hoạch chờ duyệt (`SUBMITTED`)** trên tổng số **"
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

        boolean asksAttendance = AiTextUtils.containsAny(norm, "chuyen can", "ti le chuyen can", "vang toan truong", "diem danh");
        boolean asksHeadcount = AiTextUtils.containsAny(norm, "si so", "bao nhieu hoc sinh", "thong ke hoc sinh", "tong quan truong");
        boolean asksPriorAcademic = AiTextUtils.containsAny(norm, "pho hoc luc", "ket qua nam truoc", "xep loai nam truoc", "tong ket nam truoc", "danh hieu nam truoc");
        boolean asksTimetableOrGradebooks = AiTextUtils.containsAny(norm, "thoi khoa bieu da cong bo", "so diem khoa", "chua khoa", "tien do so diem", "thoi khoa bieu hoc ky");

        if (!asksAttendance && !asksHeadcount && !asksPriorAcademic && !asksTimetableOrGradebooks) {
            return Optional.empty();
        }
        recordPersonalReadAudit(viewer, "SCHOOL_EXECUTIVE_SUMMARY", null);

        if (asksAttendance && curYear != null) {
            LocalDate maxDate = jdbc.query("""
                    SELECT max(s.session_date) FROM attendance_sessions s
                    JOIN classes c ON c.id = s.class_id WHERE c.academic_year_id = ?
                    """, rs -> rs.next() && rs.getDate(1) != null ? rs.getDate(1).toLocalDate() : LocalDate.now(SCHOOL_ZONE),
                    curYear.getId());
            LocalDate weekStart = maxDate.minusDays(6);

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

            String msg = "Báo cáo chuyên cần toàn trường tuần gần nhất (**" + weekStart + "** → **" + maxDate + "**, năm học **" + curYear.getName() + "**):\n"
                    + "• Tỉ lệ chuyên cần toàn trường: **" + rate + "** (" + present + "/" + total + " lượt điểm danh có mặt)\n"
                    + "• Số lượt vắng có phép: **" + excused + "** | Vắng không phép: **" + unexcused + "**";
            var table = new AiService.StructuredData(
                    "TABLE", "Tỉ lệ chuyên cần theo khối (" + weekStart + " đến " + maxDate + ")",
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
            String pyName = String.valueOf(priorYears.getFirst().get("name"));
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

        String msg = "Số liệu điều hành toàn trường năm học **" + curYear.getName() + "**:\n"
                + "• Tổng sĩ số đang học: **" + totalStudents + " học sinh** / **" + totalClasses + " lớp**\n"
                + "• Thời khóa biểu " + (curTerm == null ? "" : curTerm.getName()) + ": **" + tkbStatusText + "**\n"
                + "• Tiến độ sổ điểm học kỳ hiện tại: Đang mở nhập (`OPEN`): **" + gbOpen
                + "** | Đã khóa (`LOCKED`): **" + gbLocked + "** | Đã công bố (`PUBLISHED`): **" + gbPub + "**";
        var table = new AiService.StructuredData(
                "TABLE", "Quy mô lớp và sĩ số theo khối — " + curYear.getName(),
                List.of("Khối", "Số lớp", "Sĩ số đang học"), gradeCounts, List.of());
        return Optional.of(personalAnswer(msg, table, viewer));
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

    private static String enrichWithFollowUpContext(String norm, List<AiService.SessionTurn> history) {
        if (history == null || history.isEmpty()) {
            return norm;
        }
        boolean shortFollowUp = norm.split("\\s+").length <= 6
                && AiTextUtils.containsAny(norm, "con", "the con", "ngay mai", "hom nay", "mon", "toan", "van", "anh", "ly", "hoa", "sinh", "su", "dia", "tin");
        if (!shortFollowUp) {
            return norm;
        }
        String prevNorm = AiTextUtils.normalizeAscii(history.getLast().question());
        if (AiTextUtils.resolveSubjectId(norm) != null && prevNorm.contains("diem") && !norm.contains("diem")) {
            return "diem " + norm;
        }
        if (AiTextUtils.containsAny(norm, "ngay mai", "thu hai", "thu ba", "thu tu", "thu nam", "thu sau", "thu bay")
                && (prevNorm.contains("thoi khoa bieu") || prevNorm.contains("hoc gi") || prevNorm.contains("lich day"))) {
            return (prevNorm.contains("lich day") ? "lich day " : "thoi khoa bieu ") + norm;
        }
        return norm;
    }

    private static boolean isPersonalOrSchoolLiveIntent(String norm) {
        return AiTextUtils.containsAny(norm,
                "cua em", "cua toi", "cua con", "em hoc", "con toi", "lop chu nhiem", "lich day",
                "sach em", "sach dang muon", "khi nao het han", "han tra", "nghi bao nhieu", "vang bao nhieu",
                "de on tap", "de duoc giao", "ti le chuyen can", "si so", "pho hoc luc", "so diem",
                "ke hoach to", "yeu cau cho duyet", "hom nay", "ngay mai", "hoc ba nam truoc", "diem toan",
                "diem van", "diem anh", "diem ly", "diem hoa", "diem sinh", "diem su", "diem dia", "diem tin");
    }

    private static boolean isPublicRegulationQuestion(String norm) {
        return AiTextUtils.containsAny(norm,
                "quy dinh", "quy che", "thong tu 22", "dieu le", "tuyen sinh", "dia chi", "lien he",
                "dieu kien", "cong thuc", "cach dang ky", "huong dan");
    }

    private static boolean isPureRegulationQuestion(String norm) {
        boolean hasRuleWord = AiTextUtils.containsAny(norm,
                "thong tu 22", "dieu 9", "dieu 7", "dieu 12", "dieu 15", "dieu le", "cong thuc tinh",
                "dieu kien len lop", "dieu kien hoc sinh xuat sac", "quy dinh muon sach", "noi quy hoc sinh",
                "dia chi truong", "tuyen sinh lop 10");
        boolean hasSelfRef = AiTextUtils.containsAny(norm, "cua em", "cua toi", "cua con", "em dang", "lop em", "lop toi");
        return hasRuleWord && !hasSelfRef;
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
                "Xin lỗi, bạn không có quyền xem điểm số, chuyên cần, mượn sách hay hồ sơ cá nhân của người khác hoặc ngoài phạm vi lớp được phân công. Trợ lý chỉ dùng dữ liệu bạn được phép xem.",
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
        return switch (st) {
            case "EXCUSED_ABSENCE" -> "Vắng có phép";
            case "UNEXCUSED_ABSENCE" -> "Vắng không phép";
            case "LATE" -> "Đi trễ";
            default -> st;
        };
    }

    private static String labelGradebookStatus(String st) {
        return switch (st) {
            case "PUBLISHED" -> "Đã công bố";
            case "LOCKED" -> "Đã khóa sổ";
            case "OPEN" -> "Đang nhập (OPEN)";
            case "UNINITIALIZED" -> "Chưa khởi tạo";
            default -> st;
        };
    }
}
