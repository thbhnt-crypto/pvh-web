package vn.edu.thptphanvanhon.backend.modules.examsession;

import org.apache.poi.ss.usermodel.FormulaEvaluator;
import org.apache.poi.ss.usermodel.PrintSetup;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.AcademicYear;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.ClassEntity;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Student;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Subject;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Term;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.AcademicYearRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.ClassEntityRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.StudentRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.SubjectRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.TermRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.examsession.ExamSessionDtos.*;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Assessment;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Score;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.AssessmentRepository;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.ScoreRepository;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22Calculator;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22GradingService;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit.Styles;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Time;
import java.sql.Timestamp;
import java.text.Collator;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service
@Transactional(readOnly = true)
public class ExamSessionService {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final int DEFAULT_SEAT_COLS = 4;
    private static final int DEFAULT_SEAT_ROWS = 6;
    private static final int MAX_ROOM_STUDENTS = 24;

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final AcademicYearRepository years;
    private final TermRepository terms;
    private final ClassEntityRepository classes;
    private final SubjectRepository subjects;
    private final StudentRepository students;
    private final AssessmentRepository assessments;
    private final ScoreRepository scores;
    private final Tt22GradingService tt22Grading;
    private final AcademicAccess access;
    private final AuditService audit;

    public ExamSessionService(
            JdbcTemplate jdbc,
            NamedParameterJdbcTemplate namedJdbc,
            AcademicYearRepository years,
            TermRepository terms,
            ClassEntityRepository classes,
            SubjectRepository subjects,
            StudentRepository students,
            AssessmentRepository assessments,
            ScoreRepository scores,
            Tt22GradingService tt22Grading,
            AcademicAccess access,
            AuditService audit) {
        this.jdbc = jdbc;
        this.namedJdbc = namedJdbc;
        this.years = years;
        this.terms = terms;
        this.classes = classes;
        this.subjects = subjects;
        this.students = students;
        this.assessments = assessments;
        this.scores = scores;
        this.tt22Grading = tt22Grading;
        this.access = access;
        this.audit = audit;
    }

    private record SessionRow(
            Long id, String code, String name, String examType,
            Long academicYearId, String academicYearName,
            Long termId, int termNumber, String termName,
            LocalDate startDate, LocalDate endDate,
            int maxStudentsPerRoom, String status, String notes,
            long version, Instant createdAt, Instant updatedAt) {}

    private record ScheduleRow(
            Long id, Long sessionId, int grade, String subjectId, String subjectName,
            String evaluationMode, boolean compulsory, LocalDate examDate,
            String shift, LocalTime startTime, LocalTime endTime, int durationMin, long version) {}

    private record StudentSortEntry(
            Long studentId, String studentCode, String fullName, LocalDate dateOfBirth,
            String firstName, String middleName, String lastName,
            Long classId, String className, int grade,
            Long classCombinationId, Long studentCombinationId) {}

    private record PhysicalRoom(Long id, String code, String name, String type, int capacity) {}

    private record TeacherPoolRow(
            Long id, String code, String fullName,
            String departmentId, String departmentName,
            String mainSubjectId, String mainSubjectName) {}

    private record RoomSlotContext(
            Long examRoomId, Long sessionId, Long academicYearId, Long termId, Long scheduleId,
            int grade, String subjectId, String subjectName, String evaluationMode,
            LocalDate examDate, String shift, LocalTime startTime, LocalTime endTime, int durationMin,
            Long roomId, String roomCode, String roomName, int roomOrder, String roomLabel,
            int maxCapacity, int seatRows, int seatCols, long version) {}

    private record TimetableSlotWindow(int dayOfWeek, String session, int periodNo, LocalTime start, LocalTime end) {}
    private record LessonLogBusySlot(LocalDate date, LocalTime start, LocalTime end, int periodNo, String session) {}
    private record ExamBusyWindow(Long examRoomId, LocalDate date, String shift, LocalTime start, LocalTime end) {}

    private static final class ProctorConstraintState {
        // All subjects a teacher teaches across ALL grades (main_subject_id + teaching_assignments + PUBLISHED TKB)
        final Map<Long, Set<String>> teacherAllSubjects = new HashMap<>();
        final Map<Long, List<TimetableSlotWindow>> publishedTkbByTeacher = new HashMap<>();
        final Map<Long, List<TimetableSlotWindow>> unavailabilityByTeacher = new HashMap<>();
        final Map<Long, List<LessonLogBusySlot>> lessonLogsByTeacher = new HashMap<>();
        final Map<Long, List<ExamBusyWindow>> busyExamWindows = new HashMap<>();
    }

    // =========================================================================
    // Labels & Helpers
    // =========================================================================

    private boolean isManager(UserPrincipal p) {
        return access.schoolReader(p);
    }

    private boolean isTeacher(UserPrincipal p) {
        return access.role(p, "teacher", "gv_bomon", "gv_chunhiem", "to_truong", "to_pho");
    }

    private void assertManager(UserPrincipal p) {
        if (!isManager(p)) {
            throw forbidden("Chỉ Giáo vụ hoặc Ban Giám hiệu được phép thực hiện thao tác quản trị kỳ thi tập trung.");
        }
    }

    private void assertStaffOrTeacher(UserPrincipal p) {
        if (!isManager(p) && !isTeacher(p)) {
            throw forbidden("Chỉ Ban Giám hiệu, Giáo vụ hoặc Giáo viên được truy cập dữ liệu quản lý kỳ thi.");
        }
    }

    private static AppException forbidden(String message) {
        return new AppException(HttpStatus.FORBIDDEN, "EXAM_SESSION_FORBIDDEN", message);
    }

    private static OffsetDateTime toOffset(Instant instant) {
        return instant == null ? null : instant.atZone(VN_ZONE).toOffsetDateTime();
    }

    private static Instant toInstant(Timestamp ts) {
        return ts == null ? null : ts.toInstant();
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    private static String nonBlankOrDefault(String s, String fallback) {
        return (s == null || s.isBlank()) ? fallback : s.trim();
    }

    private static String normalizeExamType(String raw) {
        if (raw == null || raw.isBlank()) return "MIDTERM";
        String up = raw.trim().toUpperCase(Locale.ROOT);
        if ("CK".equals(up) || "FINAL".equals(up)) return "FINAL";
        if ("GK".equals(up) || "MIDTERM".equals(up)) return "MIDTERM";
        throw invalid("Loại kỳ thi không hợp lệ (chấp nhận GK/MIDTERM hoặc CK/FINAL).");
    }

    private static String normalizeSessionStatus(String raw, String fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        String up = raw.trim().toUpperCase(Locale.ROOT);
        return switch (up) {
            case "DRAFT", "PLANNED", "ARRANGED", "PUBLISHED", "COMPLETED", "LOCKED" -> up;
            default -> throw invalid("Trạng thái kỳ thi không hợp lệ: " + raw);
        };
    }

    private static String normalizeShift(String raw) {
        if (raw == null || raw.isBlank()) return "MORNING_1";
        String up = raw.trim().toUpperCase(Locale.ROOT);
        return switch (up) {
            case "MORNING_1", "MORNING_2", "AFTERNOON_1", "AFTERNOON_2", "MORNING", "AFTERNOON", "CA_1", "CA_2" -> up;
            default -> throw invalid("Ca thi không hợp lệ: " + raw);
        };
    }

    private static LocalTime parseTimeOrDefault(String raw, String shift) {
        if (raw != null && !raw.isBlank()) {
            String trimmed = raw.trim();
            if (trimmed.length() == 8) trimmed = trimmed.substring(0, 5);
            return LocalTime.parse(trimmed, TIME_FMT);
        }
        return switch (shift) {
            case "MORNING_2", "CA_2" -> LocalTime.of(9, 15);
            case "AFTERNOON", "AFTERNOON_1" -> LocalTime.of(13, 30);
            case "AFTERNOON_2" -> LocalTime.of(15, 15);
            default -> LocalTime.of(7, 30);
        };
    }

    public static String examTypeLabel(String examType) {
        return "FINAL".equalsIgnoreCase(examType) || "CK".equalsIgnoreCase(examType)
                ? "Kiểm tra Cuối kỳ" : "Kiểm tra Giữa kỳ";
    }

    public static String statusLabel(String status) {
        if (status == null) return "";
        return switch (status) {
            case "DRAFT" -> "Bản nháp";
            case "PLANNED" -> "Đã lập kế hoạch";
            case "ARRANGED" -> "Đã xếp phòng thi";
            case "PUBLISHED" -> "Đã công bố";
            case "COMPLETED" -> "Đã hoàn thành";
            case "LOCKED" -> "Đã khóa";
            default -> status;
        };
    }

    public static String shiftLabel(String shift) {
        if (shift == null) return "";
        return switch (shift) {
            case "MORNING_1" -> "Ca 1 Sáng";
            case "MORNING_2" -> "Ca 2 Sáng";
            case "AFTERNOON_1" -> "Ca 1 Chiều";
            case "AFTERNOON_2" -> "Ca 2 Chiều";
            case "MORNING" -> "Buổi sáng";
            case "AFTERNOON" -> "Buổi chiều";
            case "CA_1" -> "Ca 1";
            case "CA_2" -> "Ca 2";
            default -> shift;
        };
    }

    public static String dayLabel(LocalDate date) {
        return switch (date.getDayOfWeek().getValue()) {
            case 1 -> "Thứ Hai";
            case 2 -> "Thứ Ba";
            case 3 -> "Thứ Tư";
            case 4 -> "Thứ Năm";
            case 5 -> "Thứ Sáu";
            case 6 -> "Thứ Bảy";
            case 7 -> "Chủ Nhật";
            default -> "";
        };
    }

    public static String evaluationModeLabel(String mode) {
        return "COMMENT".equals(mode) ? "Nhận xét (Đạt / Chưa đạt)" : "Tính điểm (Thang 10)";
    }

    public static String attendanceStatusLabel(String status) {
        if (status == null) return "Có mặt";
        return switch (status) {
            case "EXCUSED" -> "Vắng có phép (Đủ điều kiện thi bù L2)";
            case "UNEXCUSED" -> "Vắng không phép (0,0 điểm / Chưa đạt)";
            default -> "Có mặt";
        };
    }

    public static String absenceTypeLabel(String absType) {
        if (absType == null || "NONE".equals(absType) || "PRESENT".equals(absType)) return "Có mặt";
        return switch (absType) {
            case "EXCUSED" -> "Vắng có phép";
            case "UNEXCUSED" -> "Vắng không phép";
            default -> absType;
        };
    }

    public static String commentLabel(String comment) {
        if ("DAT".equals(comment)) return "Đạt";
        if ("CHUA_DAT".equals(comment)) return "Chưa đạt";
        return null;
    }

    private static String toSeatCode(int seatRow, int seatCol) {
        return "D" + seatCol + "-B" + seatRow;
    }

    private static String toSeatLabel(int seatNo) {
        return "B" + String.format(Locale.ROOT, "%02d", seatNo);
    }

    private static String normalizeAbsenceInput(String raw) {
        if (raw == null || raw.isBlank()) return "NONE";
        String up = raw.trim().toUpperCase(Locale.ROOT);
        if ("PRESENT".equals(up) || "NONE".equals(up)) return "NONE";
        if ("EXCUSED".equals(up)) return "EXCUSED";
        if ("UNEXCUSED".equals(up)) return "UNEXCUSED";
        throw invalid("Trạng thái dự thi không hợp lệ: " + raw);
    }

    private static String toCandidateAttendanceStatus(String absenceType) {
        return switch (absenceType) {
            case "EXCUSED" -> "EXCUSED";
            case "UNEXCUSED" -> "UNEXCUSED";
            default -> "PRESENT";
        };
    }

    private static String toScoreAbsenceType(String candidateAttStatus) {
        return switch (candidateAttStatus == null ? "PRESENT" : candidateAttStatus) {
            case "EXCUSED" -> "EXCUSED";
            case "UNEXCUSED" -> "UNEXCUSED";
            default -> "NONE";
        };
    }

    private static String formatDisplayScore(BigDecimal score, String commentValue, String absenceType) {
        if ("EXCUSED".equals(absenceType)) return "Vắng có phép";
        if ("UNEXCUSED".equals(absenceType)) return "Vắng không phép";
        if (score != null) return score.setScale(1, RoundingMode.HALF_UP).toPlainString();
        if (commentValue != null) return commentLabel(commentValue);
        return "—";
    }

    // =========================================================================
    // B.1. Quản lý Kỳ thi & Ca thi (slots / schedules)
    // =========================================================================

    public List<ExamSessionDto> listSessions(Long academicYearId, Long termId, UserPrincipal p) {
        assertStaffOrTeacher(p);
        return namedJdbc.query(sessionSummarySelectSql() + """
                 WHERE (CAST(:yearId AS BIGINT) IS NULL OR es.academic_year_id = :yearId)
                   AND (CAST(:termId AS BIGINT) IS NULL OR es.term_id = :termId)
                 ORDER BY es.start_date DESC, es.id DESC
                """,
                new MapSqlParameterSource()
                        .addValue("yearId", academicYearId)
                        .addValue("termId", termId),
                (rs, i) -> mapSessionDto(rs));
    }

    @Transactional
    public ExamSessionDto createSession(CreateExamSessionInput input, UserPrincipal p) {
        assertManager(p);
        AcademicYear year = required(years.findById(input.academicYearId()));
        Term term = required(terms.findById(input.termId()));
        if (!term.getAcademicYear().getId().equals(year.getId())) {
            throw invalid("Học kỳ không thuộc năm học đã chọn.");
        }
        if (input.endDate().isBefore(input.startDate())) {
            throw invalid("Ngày kết thúc kỳ thi phải lớn hơn hoặc bằng ngày bắt đầu.");
        }
        String normType = normalizeExamType(input.examType());
        String normStatus = normalizeSessionStatus(input.status(), "PLANNED");
        int maxPerRoom = input.maxStudentsPerRoom() == null
                ? MAX_ROOM_STUDENTS
                : Math.min(MAX_ROOM_STUDENTS, input.maxStudentsPerRoom());

        String explicitCode = blankToNull(input.code());
        if (explicitCode != null) {
            Boolean dup = jdbc.queryForObject(
                    "SELECT EXISTS (SELECT 1 FROM exam_sessions WHERE code = ?)", Boolean.class, explicitCode);
            if (Boolean.TRUE.equals(dup)) {
                throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_EXAM_CODE",
                        "Mã kỳ thi đã tồn tại: " + explicitCode);
            }
        }

        Long createdId = Objects.requireNonNull(jdbc.queryForObject("""
                INSERT INTO exam_sessions (
                    code, name, exam_type, academic_year_id, term_id,
                    start_date, end_date, max_students_per_room, status, notes, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class,
                explicitCode, input.name().trim(), normType,
                year.getId(), term.getId(), input.startDate(), input.endDate(),
                maxPerRoom, normStatus, blankToNull(input.notes()), p.getId()));

        if (explicitCode == null) {
            String autoCode = "KT-" + ("FINAL".equals(normType) ? "CK" : "GK")
                    + "-HK" + term.getTermNumber() + "-" + createdId;
            jdbc.update("UPDATE exam_sessions SET code = ? WHERE id = ?", autoCode, createdId);
        }

        recordAudit(p, "EXAM_SESSION_CREATED", createdId.toString());
        return loadSessionDtoOrThrow(createdId);
    }

    @Transactional
    public ExamSessionDto updateSession(Long id, UpdateExamSessionInput input, UserPrincipal p) {
        assertManager(p);
        SessionRow existing = loadSessionRowForUpdate(id);
        if (input.version() != null) {
            version(input.version(), existing.version());
        }
        Long yearId = input.academicYearId() != null ? input.academicYearId() : existing.academicYearId();
        Long termId = input.termId() != null ? input.termId() : existing.termId();
        AcademicYear year = required(years.findById(yearId));
        Term term = required(terms.findById(termId));
        if (!term.getAcademicYear().getId().equals(year.getId())) {
            throw invalid("Học kỳ không thuộc năm học đã chọn.");
        }
        LocalDate startDate = input.startDate() != null ? input.startDate() : existing.startDate();
        LocalDate endDate = input.endDate() != null ? input.endDate() : existing.endDate();
        if (endDate.isBefore(startDate)) {
            throw invalid("Ngày kết thúc kỳ thi phải lớn hơn hoặc bằng ngày bắt đầu.");
        }

        Boolean outOfBoundsSchedule = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM exam_schedules
                    WHERE session_id = ? AND (exam_date < ? OR exam_date > ?)
                )
                """, Boolean.class, id, startDate, endDate);
        if (Boolean.TRUE.equals(outOfBoundsSchedule)) {
            throw invalid("Khoảng ngày mới không bao phủ các ca thi đã lên lịch trong kỳ thi này.");
        }

        String nextName = input.name() != null && !input.name().isBlank() ? input.name().trim() : existing.name();
        String nextType = input.examType() != null && !input.examType().isBlank()
                ? normalizeExamType(input.examType()) : existing.examType();
        String nextStatus = input.status() != null && !input.status().isBlank()
                ? normalizeSessionStatus(input.status(), existing.status()) : existing.status();
        int maxPerRoom = input.maxStudentsPerRoom() == null
                ? existing.maxStudentsPerRoom()
                : Math.min(MAX_ROOM_STUDENTS, input.maxStudentsPerRoom());
        String nextCode = input.code() != null && !input.code().isBlank() ? input.code().trim() : existing.code();
        String nextNotes = input.notes() != null ? blankToNull(input.notes()) : existing.notes();

        jdbc.update("""
                UPDATE exam_sessions
                SET code = ?, name = ?, exam_type = ?, academic_year_id = ?, term_id = ?,
                    start_date = ?, end_date = ?, max_students_per_room = ?, status = ?, notes = ?,
                    version = version + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                nextCode, nextName, nextType, year.getId(), term.getId(),
                startDate, endDate, maxPerRoom, nextStatus, nextNotes, id);

        recordAudit(p, "EXAM_SESSION_UPDATED", id.toString());
        return loadSessionDtoOrThrow(id);
    }

    @Transactional
    public void deleteSession(Long id, UserPrincipal p) {
        assertManager(p);
        loadSessionRowForUpdate(id);
        Boolean hasSynced = jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM exam_candidates WHERE session_id = ? AND synced_to_gradebook = TRUE)
                """, Boolean.class, id);
        if (Boolean.TRUE.equals(hasSynced)) {
            throw new AppException(HttpStatus.CONFLICT, "EXAM_SESSION_ALREADY_SYNCED",
                    "Kỳ thi đã có điểm đồng bộ vào sổ điểm TT22, không thể xóa.");
        }
        jdbc.update("DELETE FROM exam_sessions WHERE id = ?", id);
        recordAudit(p, "EXAM_SESSION_DELETED", id.toString());
    }

    @Transactional
    public ExamSessionDto publishSession(Long id, UserPrincipal p) {
        assertManager(p);
        SessionRow existing = loadSessionRowForUpdate(id);
        if ("LOCKED".equals(existing.status())) {
            throw new AppException(HttpStatus.CONFLICT, "EXAM_SESSION_LOCKED",
                    "Kỳ thi đã khóa, không thể thay đổi trạng thái công bố.");
        }
        jdbc.update("""
                UPDATE exam_sessions
                SET status = 'PUBLISHED', version = version + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, id);
        recordAudit(p, "EXAM_SESSION_PUBLISHED", id.toString());
        return loadSessionDtoOrThrow(id);
    }

    public ExamSessionDetailDto getSessionDetail(Long id, UserPrincipal p) {
        assertStaffOrTeacher(p);
        ExamSessionDto summary = loadSessionDtoOrThrow(id);
        List<ExamSlotDto> slots = loadSlotDtos(id);

        int totalRooms = slots.stream().mapToInt(ExamSlotDto::roomCount).sum();
        int totalCandidateSlots = slots.stream().mapToInt(ExamSlotDto::candidateCount).sum();
        int assignedProctors = slots.stream().mapToInt(ExamSlotDto::proctorAssignedCount).sum();
        int scoredSlots = slots.stream().mapToInt(ExamSlotDto::scoredCount).sum();
        int syncedSlots = slots.stream().mapToInt(ExamSlotDto::syncedCount).sum();
        Integer regCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM exam_registrations WHERE session_id = ?", Integer.class, id);

        ExamSessionStatsDto stats = new ExamSessionStatsDto(
                slots.size(), totalRooms, regCount == null ? 0 : regCount,
                totalCandidateSlots, assignedProctors, totalRooms * 2, scoredSlots, syncedSlots);
        return new ExamSessionDetailDto(summary, slots, slots, stats);
    }

    public List<ExamSlotDto> listSlots(Long sessionId, UserPrincipal p) {
        assertStaffOrTeacher(p);
        loadSessionRow(sessionId);
        return loadSlotDtos(sessionId);
    }

    @Transactional
    public ExamSlotDto createSlot(Long sessionId, UpsertExamSlotInput input, UserPrincipal p) {
        assertManager(p);
        SessionRow session = loadSessionRowForUpdate(sessionId);
        ParsedSlot ps = parseAndValidateSlot(session, input);

        Boolean dupSubj = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM exam_schedules
                    WHERE session_id = ? AND grade = ? AND subject_id = ?
                )
                """, Boolean.class, sessionId, ps.grade(), ps.subjectId());
        if (Boolean.TRUE.equals(dupSubj)) {
            throw new AppException(HttpStatus.CONFLICT, "SCHEDULE_CONFLICT",
                    "Môn " + ps.subjectId() + " của Khối " + ps.grade() + " đã có trong lịch thi.");
        }
        assertNoGradeTimeConflict(sessionId, null, ps);

        Long slotId = Objects.requireNonNull(jdbc.queryForObject("""
                INSERT INTO exam_schedules (
                    session_id, grade, subject_id, exam_date, shift, start_time, end_time, duration_min
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class,
                sessionId, ps.grade(), ps.subjectId(), ps.examDate(), ps.shift(),
                Time.valueOf(ps.startTime()), Time.valueOf(ps.endTime()), ps.durationMin()));

        if ("DRAFT".equals(session.status())) {
            jdbc.update("UPDATE exam_sessions SET status = 'PLANNED', version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?", sessionId);
        }
        recordAudit(p, "EXAM_SLOT_CREATED", slotId.toString());
        return loadSlotDtos(sessionId).stream().filter(s -> s.id().equals(slotId)).findFirst().orElseThrow();
    }

    @Transactional
    public ExamSlotDto updateSlot(Long sessionId, Long slotId, UpsertExamSlotInput input, UserPrincipal p) {
        assertManager(p);
        SessionRow session = loadSessionRowForUpdate(sessionId);
        Boolean exists = jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM exam_schedules WHERE id = ? AND session_id = ?)",
                Boolean.class, slotId, sessionId);
        if (!Boolean.TRUE.equals(exists)) {
            throw new AppException(HttpStatus.NOT_FOUND, "EXAM_SLOT_NOT_FOUND", "Không tìm thấy ca thi cần cập nhật.");
        }
        ParsedSlot ps = parseAndValidateSlot(session, input);

        Boolean dupSubj = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM exam_schedules
                    WHERE session_id = ? AND grade = ? AND subject_id = ? AND id <> ?
                )
                """, Boolean.class, sessionId, ps.grade(), ps.subjectId(), slotId);
        if (Boolean.TRUE.equals(dupSubj)) {
            throw new AppException(HttpStatus.CONFLICT, "SCHEDULE_CONFLICT",
                    "Môn " + ps.subjectId() + " của Khối " + ps.grade() + " đã tồn tại ở ca thi khác.");
        }
        assertNoGradeTimeConflict(sessionId, slotId, ps);

        jdbc.update("""
                UPDATE exam_schedules
                SET grade = ?, subject_id = ?, exam_date = ?, shift = ?,
                    start_time = ?, end_time = ?, duration_min = ?, version = version + 1
                WHERE id = ? AND session_id = ?
                """,
                ps.grade(), ps.subjectId(), ps.examDate(), ps.shift(),
                Time.valueOf(ps.startTime()), Time.valueOf(ps.endTime()), ps.durationMin(),
                slotId, sessionId);

        recordAudit(p, "EXAM_SLOT_UPDATED", slotId.toString());
        return loadSlotDtos(sessionId).stream().filter(s -> s.id().equals(slotId)).findFirst().orElseThrow();
    }

    @Transactional
    public void deleteSlot(Long sessionId, Long slotId, UserPrincipal p) {
        assertManager(p);
        loadSessionRowForUpdate(sessionId);
        Boolean synced = jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM exam_candidates WHERE schedule_id = ? AND synced_to_gradebook = TRUE)",
                Boolean.class, slotId);
        if (Boolean.TRUE.equals(synced)) {
            throw new AppException(HttpStatus.CONFLICT, "SCHEDULE_ALREADY_SYNCED",
                    "Không thể xóa ca thi đã đồng bộ điểm vào sổ điểm bộ môn.");
        }
        int deleted = jdbc.update("DELETE FROM exam_schedules WHERE id = ? AND session_id = ?", slotId, sessionId);
        if (deleted == 0) {
            throw new AppException(HttpStatus.NOT_FOUND, "EXAM_SLOT_NOT_FOUND", "Không tìm thấy ca thi cần xóa.");
        }
        recordAudit(p, "EXAM_SLOT_DELETED", slotId.toString());
    }

    @Transactional
    public List<ExamSlotDto> updateSchedules(Long sessionId, UpdateExamSchedulesInput input, UserPrincipal p) {
        assertManager(p);
        SessionRow session = loadSessionRowForUpdate(sessionId);
        List<ParsedSlot> parsed = new ArrayList<>(input.schedules().size());
        Set<String> seenGradeSubject = new HashSet<>();

        for (UpsertExamSlotInput item : input.schedules()) {
            ParsedSlot ps = parseAndValidateSlot(session, item);
            String gsKey = ps.grade() + ":" + ps.subjectId();
            if (!seenGradeSubject.add(gsKey)) {
                throw new AppException(HttpStatus.CONFLICT, "SCHEDULE_CONFLICT",
                        "Môn " + ps.subjectId() + " của Khối " + ps.grade() + " bị khai báo trùng lặp trong lịch thi.");
            }
            parsed.add(ps);
        }

        for (int i = 0; i < parsed.size(); i++) {
            for (int j = i + 1; j < parsed.size(); j++) {
                ParsedSlot a = parsed.get(i);
                ParsedSlot b = parsed.get(j);
                if (a.grade() == b.grade() && a.examDate().equals(b.examDate())) {
                    boolean overlap = a.shift().equals(b.shift())
                            || (a.startTime().isBefore(b.endTime()) && b.startTime().isBefore(a.endTime()));
                    if (overlap) {
                        throw new AppException(HttpStatus.CONFLICT, "SCHEDULE_CONFLICT",
                                "Trùng giờ thi của Khối " + a.grade() + " ngày " + a.examDate()
                                        + " giữa môn " + a.subjectId() + " và môn " + b.subjectId() + ".");
                    }
                }
            }
        }

        Map<String, Long> existingByKey = new HashMap<>();
        jdbc.query("SELECT id, grade, subject_id FROM exam_schedules WHERE session_id = ?", rs -> {
            existingByKey.put(rs.getInt(2) + ":" + rs.getString(3), rs.getLong(1));
        }, sessionId);

        for (Map.Entry<String, Long> old : existingByKey.entrySet()) {
            if (!seenGradeSubject.contains(old.getKey())) {
                Boolean synced = jdbc.queryForObject(
                        "SELECT EXISTS (SELECT 1 FROM exam_candidates WHERE schedule_id = ? AND synced_to_gradebook = TRUE)",
                        Boolean.class, old.getValue());
                if (Boolean.TRUE.equals(synced)) {
                    throw new AppException(HttpStatus.CONFLICT, "SCHEDULE_ALREADY_SYNCED",
                            "Không thể gỡ môn thi đã đồng bộ điểm vào sổ điểm bộ môn (" + old.getKey() + ").");
                }
                jdbc.update("DELETE FROM exam_schedules WHERE id = ?", old.getValue());
            }
        }

        for (ParsedSlot ps : parsed) {
            jdbc.update("""
                    INSERT INTO exam_schedules (
                        session_id, grade, subject_id, exam_date, shift, start_time, end_time, duration_min
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT (session_id, grade, subject_id) DO UPDATE
                    SET exam_date = EXCLUDED.exam_date,
                        shift = EXCLUDED.shift,
                        start_time = EXCLUDED.start_time,
                        end_time = EXCLUDED.end_time,
                        duration_min = EXCLUDED.duration_min,
                        version = exam_schedules.version + 1
                    """,
                    sessionId, ps.grade(), ps.subjectId(), ps.examDate(), ps.shift(),
                    Time.valueOf(ps.startTime()), Time.valueOf(ps.endTime()), ps.durationMin());
        }

        String nextStatus = parsed.isEmpty() ? "DRAFT"
                : ("DRAFT".equals(session.status()) ? "PLANNED" : session.status());
        jdbc.update("""
                UPDATE exam_sessions
                SET status = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, nextStatus, sessionId);

        recordAudit(p, "EXAM_SCHEDULES_UPDATED", sessionId.toString());
        return loadSlotDtos(sessionId);
    }

    private record ParsedSlot(int grade, String subjectId, LocalDate examDate, String shift,
                              LocalTime startTime, LocalTime endTime, int durationMin) {}

    private ParsedSlot parseAndValidateSlot(SessionRow session, UpsertExamSlotInput input) {
        Integer g = input.gradeLevel() != null ? input.gradeLevel() : input.grade();
        if (g == null || g < 10 || g > 12) {
            throw invalid("Vui lòng chọn khối hợp lệ (10, 11 hoặc 12).");
        }
        String normSubj = input.subjectId().trim().toUpperCase(Locale.ROOT);
        if ("CHUYEN_DE".equals(normSubj)) {
            throw invalid("Chuyên đề học tập không tổ chức thi định kỳ tập trung riêng.");
        }
        required(subjects.findById(normSubj));
        if (input.examDate().isBefore(session.startDate()) || input.examDate().isAfter(session.endDate())) {
            throw invalid("Ngày thi " + input.examDate() + " nằm ngoài khoảng ngày kỳ thi ("
                    + session.startDate() + " – " + session.endDate() + ").");
        }
        String normShift = normalizeShift(input.shift());
        int dur = input.durationMinutes() != null ? input.durationMinutes()
                : (input.durationMin() != null ? input.durationMin() : 60);
        LocalTime st = parseTimeOrDefault(input.startTime(), normShift);
        LocalTime et = (input.endTime() != null && !input.endTime().isBlank())
                ? parseTimeOrDefault(input.endTime(), normShift)
                : st.plusMinutes(dur);
        if (!et.isAfter(st)) {
            throw invalid("Giờ kết thúc phải sau giờ bắt đầu.");
        }
        return new ParsedSlot(g, normSubj, input.examDate(), normShift, st, et, dur);
    }

    private void assertNoGradeTimeConflict(Long sessionId, Long excludeSlotId, ParsedSlot ps) {
        List<ScheduleRow> existing = loadRawSchedules(sessionId);
        for (ScheduleRow other : existing) {
            if (excludeSlotId != null && excludeSlotId.equals(other.id())) continue;
            if (other.grade() == ps.grade() && other.examDate().equals(ps.examDate())) {
                boolean overlap = other.shift().equals(ps.shift())
                        || (other.startTime().isBefore(ps.endTime()) && ps.startTime().isBefore(other.endTime()));
                if (overlap) {
                    throw new AppException(HttpStatus.CONFLICT, "SCHEDULE_CONFLICT",
                            "Trùng giờ thi của Khối " + ps.grade() + " ngày " + ps.examDate()
                                    + " giữa môn " + ps.subjectId() + " và môn " + other.subjectName() + ".");
                }
            }
        }
    }

    // =========================================================================
    // B.2. Xếp phòng tự động (<= 24 HS/phòng), Sơ đồ 4x6, Đổi chỗ / Chuyển phòng
    // =========================================================================

    public List<ExamRoomDto> listRooms(Long sessionId, Long scheduleId, Integer grade, UserPrincipal p) {
        assertStaffOrTeacher(p);
        loadSessionRow(sessionId);
        List<RoomSlotContext> rooms = loadRoomContexts(sessionId, scheduleId, grade);
        return buildExamRoomDtos(rooms);
    }

    public ExamRoomDetailDto getRoomDetail(Long sessionId, Long examRoomId, UserPrincipal p) {
        assertStaffOrTeacher(p);
        RoomSlotContext room = loadRoomContextOrThrow(sessionId, examRoomId);
        List<ExamProctorDto> proctors = loadProctorsByRoomIds(List.of(examRoomId)).getOrDefault(examRoomId, List.of());
        List<ExamCandidateDto> candidates = loadRoomCandidates(examRoomId, room.subjectId(), room.termId(), room.grade(), p);
        List<ExamRoomClassCountDto> breakdown = buildClassBreakdown(candidates.stream()
                .map(ExamCandidateDto::className).toList());
        return new ExamRoomDetailDto(
                room.examRoomId(), room.examRoomId(), room.examRoomId(), room.roomId(),
                room.sessionId(), room.scheduleId(), room.scheduleId(),
                room.grade(), room.grade(), room.subjectId(), room.subjectName(),
                room.evaluationMode(), evaluationModeLabel(room.evaluationMode()),
                room.examDate(), dayLabel(room.examDate()),
                room.shift(), shiftLabel(room.shift()),
                TIME_FMT.format(room.startTime()), TIME_FMT.format(room.endTime()),
                room.durationMin(), room.durationMin(),
                room.roomCode(), room.roomName(), room.roomOrder(), room.roomLabel(),
                room.maxCapacity(), room.maxCapacity(), room.seatRows(), room.seatCols(),
                candidates.size(), candidates.size(),
                breakdown, proctors, candidates, room.version());
    }

    @Transactional
    public AutoAssignExamRoomsResultDto autoAssignRooms(
            Long sessionId, AutoAssignExamRoomsInput input, UserPrincipal p) {
        assertManager(p);
        SessionRow session = loadSessionRowForUpdate(sessionId);
        Integer filterGrade = input == null ? null : (input.gradeLevel() != null ? input.gradeLevel() : input.grade());
        int maxPerRoom = (input != null && input.maxStudentsPerRoom() != null)
                ? Math.min(MAX_ROOM_STUDENTS, Math.max(1, input.maxStudentsPerRoom()))
                : Math.min(MAX_ROOM_STUDENTS, Math.max(1, session.maxStudentsPerRoom()));

        if (maxPerRoom != session.maxStudentsPerRoom()) {
            jdbc.update("UPDATE exam_sessions SET max_students_per_room = ?, version = version + 1 WHERE id = ?",
                    maxPerRoom, sessionId);
        }

        List<ScheduleRow> allSchedules = loadRawSchedules(sessionId);
        List<ScheduleRow> targetSchedules = filterGrade == null ? allSchedules
                : allSchedules.stream().filter(s -> s.grade() == filterGrade).toList();
        if (targetSchedules.isEmpty()) {
            throw invalid("Vui lòng cấu hình lịch thi trước khi xếp phòng tự động.");
        }

        List<Long> targetScheduleIds = targetSchedules.stream().map(ScheduleRow::id).toList();
        Boolean hasEnteredData = namedJdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM exam_candidates
                    WHERE session_id = :sessionId
                      AND schedule_id IN (:scheduleIds)
                      AND (synced_to_gradebook = TRUE
                           OR score_value IS NOT NULL
                           OR comment_value IS NOT NULL
                           OR attendance_status <> 'PRESENT')
                )
                """, new MapSqlParameterSource()
                .addValue("sessionId", sessionId)
                .addValue("scheduleIds", targetScheduleIds), Boolean.class);
        if (Boolean.TRUE.equals(hasEnteredData)) {
            throw new AppException(HttpStatus.CONFLICT, "EXAM_SCORES_EXIST",
                    "Kỳ thi đã có dữ liệu điểm hoặc điểm danh thí sinh, không thể xếp lại phòng tự động.");
        }

        // Delete existing exam_rooms for target schedules (proctors & candidates cascade)
        namedJdbc.update("DELETE FROM exam_rooms WHERE session_id = :sessionId AND schedule_id IN (:scheduleIds)",
                new MapSqlParameterSource()
                        .addValue("sessionId", sessionId)
                        .addValue("scheduleIds", targetScheduleIds));

        // 1. Ensure unified SBD per grade in Vietnamese alphabetical order
        List<StudentSortEntry> allStudents = loadStudentsForSessionYear(session.academicYearId());
        Collator vnCollator = Collator.getInstance(Locale.forLanguageTag("vi-VN"));
        vnCollator.setStrength(Collator.TERTIARY);
        Comparator<StudentSortEntry> vnComparator = (a, b) -> {
            int c1 = vnCollator.compare(a.firstName(), b.firstName());
            if (c1 != 0) return c1;
            int c2 = vnCollator.compare(a.lastName(), b.lastName());
            if (c2 != 0) return c2;
            int c3 = vnCollator.compare(a.middleName(), b.middleName());
            if (c3 != 0) return c3;
            int c4 = vnCollator.compare(a.fullName(), b.fullName());
            if (c4 != 0) return c4;
            int c5 = a.className().compareToIgnoreCase(b.className());
            if (c5 != 0) return c5;
            int c6 = a.studentCode().compareToIgnoreCase(b.studentCode());
            if (c6 != 0) return c6;
            return Long.compare(a.studentId(), b.studentId());
        };

        Map<Integer, List<StudentSortEntry>> studentsByGrade = new TreeMap<>();
        for (StudentSortEntry st : allStudents) {
            studentsByGrade.computeIfAbsent(st.grade(), k -> new ArrayList<>()).add(st);
        }

        Map<Long, String> sbdByStudentId = new HashMap<>();
        // Load any existing registrations for grades NOT being rebuilt
        if (filterGrade != null) {
            jdbc.query("SELECT student_id, registration_no FROM exam_registrations WHERE session_id = ? AND grade <> ?",
                    rs -> { sbdByStudentId.put(rs.getLong(1), rs.getString(2)); }, sessionId, filterGrade);
            jdbc.update("DELETE FROM exam_registrations WHERE session_id = ? AND grade = ?", sessionId, filterGrade);
        } else {
            jdbc.update("DELETE FROM exam_registrations WHERE session_id = ?", sessionId);
        }

        int totalRegistrations = 0;
        for (Map.Entry<Integer, List<StudentSortEntry>> entry : studentsByGrade.entrySet()) {
            int g = entry.getKey();
            if (filterGrade != null && filterGrade != g) continue;
            List<StudentSortEntry> gradeList = entry.getValue();
            gradeList.sort(vnComparator);
            for (int idx = 0; idx < gradeList.size(); idx++) {
                StudentSortEntry st = gradeList.get(idx);
                String sbd = String.format(Locale.ROOT, "%02d%04d", g, idx + 1);
                sbdByStudentId.put(st.studentId(), sbd);
                jdbc.update("""
                        INSERT INTO exam_registrations (session_id, student_id, class_id, grade, registration_no)
                        VALUES (?, ?, ?, ?, ?)
                        """, sessionId, st.studentId(), st.classId(), g, sbd);
                totalRegistrations++;
            }
        }

        // 2. Load physical CLASSROOM rooms
        List<PhysicalRoom> physicalRooms = jdbc.query("""
                SELECT id, code, name, type, capacity
                FROM rooms
                WHERE type = 'CLASSROOM'
                ORDER BY (code LIKE 'DS-P%') DESC, code ASC, id ASC
                """, (rs, i) -> new PhysicalRoom(
                rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getInt(5)));
        if (physicalRooms.isEmpty()) {
            throw new AppException(HttpStatus.CONFLICT, "INSUFFICIENT_ROOMS",
                    "Chưa có phòng học (CLASSROOM) khả dụng trong danh mục phòng để xếp phòng thi.");
        }

        // Track rooms already occupied in overlapping time windows (e.g., other grades not filtered)
        record OccupiedRoomWindow(LocalDate date, LocalTime start, LocalTime end, Long physicalRoomId) {}
        List<OccupiedRoomWindow> occupiedWindows = new ArrayList<>();
        jdbc.query("""
                SELECT esch.exam_date, esch.start_time, esch.end_time, er.room_id
                FROM exam_rooms er
                JOIN exam_schedules esch ON esch.id = er.schedule_id
                WHERE er.session_id = ?
                """, rs -> {
                    occupiedWindows.add(new OccupiedRoomWindow(
                            rs.getDate(1).toLocalDate(), rs.getTime(2).toLocalTime(), rs.getTime(3).toLocalTime(), rs.getLong(4)));
                }, sessionId);

        Map<Long, Set<String>> comboSubjects = loadCombinationSubjectMap(session.academicYearId());
        Set<String> classSubjects = loadClassSubjectSet(session.academicYearId(), session.termId());

        int totalRoomsCreated = 0;
        int totalCandidateSeats = 0;
        int seatCols = DEFAULT_SEAT_COLS;
        int seatRows = Math.max(1, (maxPerRoom + seatCols - 1) / seatCols);
        if (seatRows < DEFAULT_SEAT_ROWS && maxPerRoom == MAX_ROOM_STUDENTS) {
            seatRows = DEFAULT_SEAT_ROWS;
        }

        for (ScheduleRow sch : targetSchedules) {
            List<StudentSortEntry> gradeStudents = studentsByGrade.getOrDefault(sch.grade(), List.of());
            List<StudentSortEntry> eligible = new ArrayList<>();
            for (StudentSortEntry st : gradeStudents) {
                if (isStudentStudyingSubject(st, sch.subjectId(), sch.compulsory(), comboSubjects, classSubjects)) {
                    eligible.add(st);
                }
            }
            if (eligible.isEmpty()) continue;

            // Sort by SBD ascending (already mixes classes naturally across the grade)
            eligible.sort(Comparator.comparing(s -> sbdByStudentId.getOrDefault(s.studentId(), "")));

            int neededRooms = (eligible.size() + maxPerRoom - 1) / maxPerRoom;
            Set<Long> busyPhysicalIds = occupiedWindows.stream()
                    .filter(w -> w.date().equals(sch.examDate())
                            && w.start().isBefore(sch.endTime())
                            && sch.startTime().isBefore(w.end()))
                    .map(OccupiedRoomWindow::physicalRoomId)
                    .collect(Collectors.toSet());

            List<PhysicalRoom> freeRooms = physicalRooms.stream()
                    .filter(r -> !busyPhysicalIds.contains(r.id()))
                    .toList();
            if (freeRooms.size() < neededRooms) {
                throw new AppException(HttpStatus.CONFLICT, "INSUFFICIENT_ROOMS",
                        "Không đủ phòng học trống cho môn " + sch.subjectName() + " Khối " + sch.grade()
                                + " (cần " + neededRooms + " phòng, hiện trống " + freeRooms.size() + " phòng).");
            }

            for (int rIdx = 0; rIdx < neededRooms; rIdx++) {
                PhysicalRoom pr = freeRooms.get(rIdx);
                int roomOrder = rIdx + 1;
                String roomLabel = "Phòng thi " + String.format(Locale.ROOT, "%02d", roomOrder)
                        + " (" + pr.name() + ")";
                Long examRoomId = Objects.requireNonNull(jdbc.queryForObject("""
                        INSERT INTO exam_rooms (
                            session_id, schedule_id, room_id, room_order, room_label,
                            max_capacity, seat_cols, seat_rows
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        RETURNING id
                        """, Long.class,
                        sessionId, sch.id(), pr.id(), roomOrder, roomLabel,
                        maxPerRoom, seatCols, seatRows));

                occupiedWindows.add(new OccupiedRoomWindow(sch.examDate(), sch.startTime(), sch.endTime(), pr.id()));
                totalRoomsCreated++;

                int from = rIdx * maxPerRoom;
                int to = Math.min(eligible.size(), from + maxPerRoom);
                for (int sIdx = from; sIdx < to; sIdx++) {
                    StudentSortEntry cand = eligible.get(sIdx);
                    int seatNo = (sIdx - from) + 1;
                    int seatRow = ((seatNo - 1) / seatCols) + 1;
                    int seatCol = ((seatNo - 1) % seatCols) + 1;
                    String seatLabel = toSeatLabel(seatNo);
                    String sbd = sbdByStudentId.get(cand.studentId());

                    jdbc.update("""
                            INSERT INTO exam_candidates (
                                session_id, schedule_id, exam_room_id, student_id, class_id,
                                registration_no, seat_no, seat_row, seat_col, seat_label, attendance_status
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PRESENT')
                            """,
                            sessionId, sch.id(), examRoomId, cand.studentId(), cand.classId(),
                            sbd, seatNo, seatRow, seatCol, seatLabel);
                    totalCandidateSeats++;
                }
            }
        }

        String nextStatus = "DRAFT".equals(session.status()) ? "PLANNED" : session.status();
        jdbc.update("""
                UPDATE exam_sessions
                SET status = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, nextStatus, sessionId);

        recordAudit(p, "EXAM_ROOMS_ARRANGED", sessionId.toString());
        List<ExamRoomDto> roomDtos = listRooms(sessionId, null, filterGrade, p);
        return new AutoAssignExamRoomsResultDto(
                sessionId, nextStatus, statusLabel(nextStatus),
                roomDtos.size(), totalCandidateSeats, maxPerRoom,
                totalRegistrations, targetSchedules.size(), totalRoomsCreated, totalCandidateSeats,
                roomDtos);
    }

    @Transactional
    public ExamRoomDto swapCandidateSeats(Long sessionId, SwapExamSeatInput input, UserPrincipal p) {
        assertManager(p);
        RoomSlotContext room = loadRoomContextOrThrow(sessionId, input.roomId());
        record CandSeat(Long id, Long roomId, int seatNo) {}

        CandSeat first = jdbc.query(
                "SELECT id, exam_room_id, seat_no FROM exam_candidates WHERE id = ? AND session_id = ? FOR UPDATE",
                rs -> rs.next() ? new CandSeat(rs.getLong(1), rs.getLong(2), rs.getInt(3)) : null,
                input.firstCandidateId(), sessionId);
        if (first == null || !first.roomId().equals(room.examRoomId())) {
            throw new AppException(HttpStatus.NOT_FOUND, "CANDIDATE_NOT_FOUND",
                    "Không tìm thấy thí sinh trong phòng thi đã chọn.");
        }

        if (input.secondCandidateId() != null) {
            CandSeat second = jdbc.query(
                    "SELECT id, exam_room_id, seat_no FROM exam_candidates WHERE id = ? AND session_id = ? FOR UPDATE",
                    rs -> rs.next() ? new CandSeat(rs.getLong(1), rs.getLong(2), rs.getInt(3)) : null,
                    input.secondCandidateId(), sessionId);
            if (second == null || !second.roomId().equals(room.examRoomId())) {
                throw new AppException(HttpStatus.NOT_FOUND, "CANDIDATE_NOT_FOUND",
                        "Thí sinh thứ hai không thuộc cùng phòng thi.");
            }
            if (!first.id().equals(second.id())) {
                int cols = room.seatCols();
                // Move first to temporary high seat to avoid UNIQUE (exam_room_id, seat_no) & (exam_room_id, seat_row, seat_col) collision
                jdbc.update("UPDATE exam_candidates SET seat_no = 999, seat_row = 99, seat_col = 99 WHERE id = ?", first.id());
                int r2 = ((first.seatNo() - 1) / cols) + 1;
                int c2 = ((first.seatNo() - 1) % cols) + 1;
                jdbc.update("""
                        UPDATE exam_candidates
                        SET seat_no = ?, seat_row = ?, seat_col = ?, seat_label = ?, version = version + 1
                        WHERE id = ?
                        """, first.seatNo(), r2, c2, toSeatLabel(first.seatNo()), second.id());
                int r1 = ((second.seatNo() - 1) / cols) + 1;
                int c1 = ((second.seatNo() - 1) % cols) + 1;
                jdbc.update("""
                        UPDATE exam_candidates
                        SET seat_no = ?, seat_row = ?, seat_col = ?, seat_label = ?, version = version + 1
                        WHERE id = ?
                        """, second.seatNo(), r1, c1, toSeatLabel(second.seatNo()), first.id());
            }
        } else {
            int cols = room.seatCols();
            int targetSeat = input.targetSeatNo() != null ? input.targetSeatNo()
                    : (input.targetSeatRow() != null && input.targetSeatCol() != null
                    ? ((input.targetSeatRow() - 1) * cols + input.targetSeatCol())
                    : 0);
            if (targetSeat < 1 || targetSeat > room.maxCapacity()) {
                throw invalid("Số ghế đích không hợp lệ (1.." + room.maxCapacity() + ").");
            }
            Boolean occupied = jdbc.queryForObject(
                    "SELECT EXISTS (SELECT 1 FROM exam_candidates WHERE exam_room_id = ? AND seat_no = ? AND id <> ?)",
                    Boolean.class, room.examRoomId(), targetSeat, first.id());
            if (Boolean.TRUE.equals(occupied)) {
                throw new AppException(HttpStatus.CONFLICT, "SEAT_CONFLICT",
                        "Ghế số " + targetSeat + " đã có thí sinh ngồi.");
            }
            int tr = ((targetSeat - 1) / cols) + 1;
            int tc = ((targetSeat - 1) % cols) + 1;
            jdbc.update("""
                    UPDATE exam_candidates
                    SET seat_no = ?, seat_row = ?, seat_col = ?, seat_label = ?, version = version + 1
                    WHERE id = ?
                    """, targetSeat, tr, tc, toSeatLabel(targetSeat), first.id());
        }

        recordAudit(p, "EXAM_SEATING_SWAPPED", room.examRoomId().toString());
        return buildExamRoomDtos(List.of(loadRoomContextOrThrow(sessionId, room.examRoomId()))).getFirst();
    }

    @Transactional
    public MoveExamCandidateResultDto moveCandidateRoom(Long sessionId, MoveExamCandidateInput input, UserPrincipal p) {
        assertManager(p);
        record CandInfo(Long id, Long scheduleId, Long currentRoomId) {}
        CandInfo cand = jdbc.query(
                "SELECT id, schedule_id, exam_room_id FROM exam_candidates WHERE id = ? AND session_id = ? FOR UPDATE",
                rs -> rs.next() ? new CandInfo(rs.getLong(1), rs.getLong(2), rs.getLong(3)) : null,
                input.candidateId(), sessionId);
        if (cand == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "CANDIDATE_NOT_FOUND", "Không tìm thấy thí sinh.");
        }
        RoomSlotContext targetRoom = loadRoomContextOrThrow(sessionId, input.targetRoomId());
        if (!targetRoom.scheduleId().equals(cand.scheduleId())) {
            throw new AppException(HttpStatus.CONFLICT, "ROOM_SCHEDULE_MISMATCH",
                    "Phòng thi đích không thuộc cùng môn/ca thi với thí sinh.");
        }
        if (!targetRoom.examRoomId().equals(cand.currentRoomId())) {
            Integer targetCount = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM exam_candidates WHERE exam_room_id = ?", Integer.class, targetRoom.examRoomId());
            if (targetCount != null && targetCount >= targetRoom.maxCapacity()) {
                throw new AppException(HttpStatus.CONFLICT, "ROOM_CAPACITY_EXCEEDED",
                        "Phòng thi đích đã đủ sĩ số tối đa (" + targetRoom.maxCapacity() + " thí sinh).");
            }
        }

        Set<Integer> usedSeats = new HashSet<>(jdbc.queryForList(
                "SELECT seat_no FROM exam_candidates WHERE exam_room_id = ? AND id <> ?",
                Integer.class, targetRoom.examRoomId(), cand.id()));

        int targetSeat;
        if (input.targetSeatNo() != null) {
            targetSeat = input.targetSeatNo();
            if (targetSeat < 1 || targetSeat > targetRoom.maxCapacity()) {
                throw invalid("Số ghế đích vượt quá sức chứa phòng (" + targetRoom.maxCapacity() + ").");
            }
            if (usedSeats.contains(targetSeat)) {
                throw new AppException(HttpStatus.CONFLICT, "SEAT_CONFLICT",
                        "Ghế số " + targetSeat + " tại phòng đích đã có thí sinh.");
            }
        } else {
            int found = -1;
            for (int s = 1; s <= targetRoom.maxCapacity(); s++) {
                if (!usedSeats.contains(s)) {
                    found = s;
                    break;
                }
            }
            if (found < 0) {
                throw new AppException(HttpStatus.CONFLICT, "ROOM_CAPACITY_EXCEEDED",
                        "Phòng thi đích không còn ghế trống.");
            }
            targetSeat = found;
        }

        int cols = targetRoom.seatCols();
        int tr = ((targetSeat - 1) / cols) + 1;
        int tc = ((targetSeat - 1) % cols) + 1;
        jdbc.update("""
                UPDATE exam_candidates
                SET exam_room_id = ?, seat_no = ?, seat_row = ?, seat_col = ?, seat_label = ?, version = version + 1
                WHERE id = ?
                """, targetRoom.examRoomId(), targetSeat, tr, tc, toSeatLabel(targetSeat), cand.id());

        recordAudit(p, "EXAM_CANDIDATE_MOVED", cand.id().toString());
        return new MoveExamCandidateResultDto(listRooms(sessionId, cand.scheduleId(), null, p));
    }

    @Transactional
    public ExamRoomDetailDto updateRoomSeating(Long sessionId, Long examRoomId, UpdateRoomSeatingInput input, UserPrincipal p) {
        assertManager(p);
        RoomSlotContext baseRoom = loadRoomContextOrThrow(sessionId, examRoomId);

        // Temporary park moved candidates to avoid unique collisions during batch swap/move
        int tempOffset = 500;
        for (SeatingMoveItemInput mv : input.moves()) {
            RoomSlotContext target = loadRoomContextOrThrow(sessionId, mv.targetExamRoomId());
            if (!target.scheduleId().equals(baseRoom.scheduleId())) {
                throw new AppException(HttpStatus.CONFLICT, "ROOM_SCHEDULE_MISMATCH",
                        "Chỉ được chuyển chỗ giữa các phòng cùng ca thi.");
            }
            if (mv.seatNo() > target.maxCapacity()) {
                throw new AppException(HttpStatus.CONFLICT, "ROOM_CAPACITY_EXCEEDED",
                        "Số ghế vượt quá sức chứa phòng thi (" + target.maxCapacity() + ").");
            }
            jdbc.update("UPDATE exam_candidates SET seat_no = ?, seat_row = 99, seat_col = ? WHERE id = ? AND session_id = ?",
                    tempOffset, (tempOffset % 100) + 1, mv.candidateId(), sessionId);
            tempOffset++;
        }

        for (SeatingMoveItemInput mv : input.moves()) {
            RoomSlotContext target = loadRoomContextOrThrow(sessionId, mv.targetExamRoomId());
            Boolean occupied = jdbc.queryForObject(
                    "SELECT EXISTS (SELECT 1 FROM exam_candidates WHERE exam_room_id = ? AND seat_no = ? AND id <> ?)",
                    Boolean.class, target.examRoomId(), mv.seatNo(), mv.candidateId());
            if (Boolean.TRUE.equals(occupied)) {
                throw new AppException(HttpStatus.CONFLICT, "SEAT_CONFLICT",
                        "Ghế số " + mv.seatNo() + " tại phòng đích đã có thí sinh.");
            }
            int cols = target.seatCols();
            int tr = ((mv.seatNo() - 1) / cols) + 1;
            int tc = ((mv.seatNo() - 1) % cols) + 1;
            jdbc.update("""
                    UPDATE exam_candidates
                    SET exam_room_id = ?, seat_no = ?, seat_row = ?, seat_col = ?, seat_label = ?, version = version + 1
                    WHERE id = ? AND session_id = ?
                    """, target.examRoomId(), mv.seatNo(), tr, tc, toSeatLabel(mv.seatNo()), mv.candidateId(), sessionId);

            Integer cnt = jdbc.queryForObject("SELECT COUNT(*) FROM exam_candidates WHERE exam_room_id = ?",
                    Integer.class, target.examRoomId());
            if (cnt != null && cnt > target.maxCapacity()) {
                throw new AppException(HttpStatus.CONFLICT, "ROOM_CAPACITY_EXCEEDED",
                        "Phòng thi vượt quá sĩ số tối đa (" + target.maxCapacity() + " thí sinh).");
            }
        }
        recordAudit(p, "EXAM_ROOM_SEATING_UPDATED", examRoomId.toString());
        return getRoomDetail(sessionId, examRoomId, p);
    }

    // =========================================================================
    // B.3. Phân công coi thi tự động & chỉnh tay (Condition 2: All-grade + Distinct Subject + <= 1 diff)
    // =========================================================================

    public ExamInvigilationOverviewDto listInvigilations(Long sessionId, UserPrincipal p) {
        assertStaffOrTeacher(p);
        SessionRow session = loadSessionRow(sessionId);
        return buildInvigilationOverview(session);
    }

    @Transactional
    public ExamInvigilationOverviewDto autoAssignInvigilations(Long sessionId, UserPrincipal p) {
        assertManager(p);
        SessionRow session = loadSessionRowForUpdate(sessionId);
        List<RoomSlotContext> rooms = loadRoomContexts(sessionId, null, null);
        if (rooms.isEmpty()) {
            throw invalid("Vui lòng xếp phòng thi trước khi phân công giám thị tự động.");
        }

        // Remove non-manual proctors in this session (keep is_manual = TRUE)
        jdbc.update("""
                DELETE FROM exam_room_proctors
                WHERE is_manual = FALSE
                  AND exam_room_id IN (SELECT id FROM exam_rooms WHERE session_id = ?)
                """, sessionId);

        List<TeacherPoolRow> teacherPool = loadEligibleTeacherPool(session.academicYearId());
        if (teacherPool.size() < 2) {
            throw new AppException(HttpStatus.CONFLICT, "INSUFFICIENT_PROCTORS",
                    "Không đủ giáo viên khả dụng để phân công 2 giám thị/phòng thi.");
        }
        Map<Long, TeacherPoolRow> teacherById = teacherPool.stream()
                .collect(Collectors.toMap(TeacherPoolRow::id, t -> t, (a, b) -> a, LinkedHashMap::new));

        ProctorConstraintState state = loadProctorConstraintState(session.academicYearId(), session.termId(), null);

        // Pre-compute shift-wide subjects tested across ALL grades in overlapping time windows of this session
        Map<Long, Set<String>> shiftSubjectsByRoomId = computeOverlappingSubjectsByRoom(rooms);

        // Load preserved manual proctors
        Map<Long, Map<Integer, Long>> existingManual = new HashMap<>();
        Map<Long, Integer> loadByTeacher = new HashMap<>();
        for (TeacherPoolRow t : teacherPool) {
            loadByTeacher.put(t.id(), 0);
        }
        jdbc.query("""
                SELECT erp.exam_room_id, erp.proctor_slot, erp.teacher_id
                FROM exam_room_proctors erp
                JOIN exam_rooms er ON er.id = erp.exam_room_id
                WHERE er.session_id = ? AND erp.is_manual = TRUE
                """, rs -> {
            long rId = rs.getLong(1);
            int slot = rs.getInt(2);
            long tId = rs.getLong(3);
            existingManual.computeIfAbsent(rId, k -> new HashMap<>()).put(slot, tId);
            loadByTeacher.merge(tId, 1, Integer::sum);
        }, sessionId);

        // Track assigned proctors (both manual and auto) in memory for fast rebalancing
        // assignments[examRoomId][0] = slot1 teacherId, assignments[examRoomId][1] = slot2 teacherId
        Map<Long, Long[]> assignments = new LinkedHashMap<>();
        Map<Long, boolean[]> isManualSlot = new HashMap<>();
        for (RoomSlotContext room : rooms) {
            Long[] pair = new Long[2];
            boolean[] man = new boolean[2];
            Map<Integer, Long> m = existingManual.getOrDefault(room.examRoomId(), Map.of());
            if (m.containsKey(1)) { pair[0] = m.get(1); man[0] = true; }
            if (m.containsKey(2)) { pair[1] = m.get(2); man[1] = true; }
            assignments.put(room.examRoomId(), pair);
            isManualSlot.put(room.examRoomId(), man);
        }

        // Order rooms by date/time, most-constrained shift first within same date
        Map<Long, RoomSlotContext> roomById = rooms.stream()
                .collect(Collectors.toMap(RoomSlotContext::examRoomId, r -> r, (a, b) -> a, LinkedHashMap::new));

        List<RoomSlotContext> orderedRooms = new ArrayList<>(rooms);
        orderedRooms.sort(Comparator.comparing(RoomSlotContext::examDate)
                .thenComparing(RoomSlotContext::startTime)
                .thenComparingInt(RoomSlotContext::grade)
                .thenComparingInt(RoomSlotContext::roomOrder));

        // Group rooms by (examDate, shift) so we can pair different-subject proctors cleanly
        Map<String, List<RoomSlotContext>> roomsByShift = new LinkedHashMap<>();
        for (RoomSlotContext rm : orderedRooms) {
            roomsByShift.computeIfAbsent(rm.examDate() + "|" + rm.shift(), k -> new ArrayList<>()).add(rm);
        }

        // Compute eligible count per shift and assign most-constrained shifts first for better balance
        List<List<RoomSlotContext>> shiftGroups = new ArrayList<>(roomsByShift.values());
        shiftGroups.sort(Comparator.comparingInt((List<RoomSlotContext> grp) -> {
            RoomSlotContext sample = grp.getFirst();
            Set<String> blockedSubjs = shiftSubjectsByRoomId.getOrDefault(sample.examRoomId(), Set.of(sample.subjectId()));
            int elig = 0;
            for (TeacherPoolRow t : teacherPool) {
                if (validateProctorHardConstraints(t, sample, blockedSubjs, state, null) == null) elig++;
            }
            return elig - grp.size() * 2;
        }).thenComparing(grp -> grp.getFirst().examDate()).thenComparing(grp -> grp.getFirst().startTime()));

        for (List<RoomSlotContext> group : shiftGroups) {
            for (RoomSlotContext room : group) {
                Long[] pair = assignments.get(room.examRoomId());
                Set<String> blockedSubjs = shiftSubjectsByRoomId.getOrDefault(room.examRoomId(), Set.of(room.subjectId()));

                for (int slotIdx = 0; slotIdx < 2; slotIdx++) {
                    if (pair[slotIdx] != null) continue;
                    Long coTeacherId = pair[1 - slotIdx];

                    // Pick lowest-load eligible teacher who does NOT share any taught subject with coTeacher
                    TeacherPoolRow chosen = teacherPool.stream()
                            .filter(t -> !Objects.equals(t.id(), coTeacherId))
                            .filter(t -> coTeacherId == null || !teachersShareSubject(t.id(), coTeacherId, state))
                            .filter(t -> validateProctorHardConstraints(t, room, blockedSubjs, state, null) == null)
                            .min(Comparator.comparingInt((TeacherPoolRow t) -> loadByTeacher.getOrDefault(t.id(), 0))
                                    .thenComparingLong(TeacherPoolRow::id))
                            .orElseThrow(() -> new AppException(HttpStatus.CONFLICT, "INSUFFICIENT_PROCTORS",
                                    "Không đủ giáo viên hợp lệ (khác môn thi mọi khối, 2 giám thị khác môn, không trùng TKB/ca thi) cho "
                                            + room.roomLabel() + " môn " + room.subjectName() + " ngày " + room.examDate() + "."));

                    pair[slotIdx] = chosen.id();
                    loadByTeacher.merge(chosen.id(), 1, Integer::sum);
                    state.busyExamWindows.computeIfAbsent(chosen.id(), k -> new ArrayList<>())
                            .add(new ExamBusyWindow(room.examRoomId(), room.examDate(), room.shift(),
                                    room.startTime(), room.endTime()));
                }
            }
        }

        // Augmenting rebalance pass: reduce maxLoad - minLoad to <= 1 across all eligible teachers
        for (int iter = 0; iter < 500; iter++) {
            int minL = Integer.MAX_VALUE;
            int maxL = Integer.MIN_VALUE;
            for (TeacherPoolRow t : teacherPool) {
                int l = loadByTeacher.getOrDefault(t.id(), 0);
                if (l < minL) minL = l;
                if (l > maxL) maxL = l;
            }
            if (maxL - minL <= 1) break;

            boolean improved = false;
            outer:
            for (Map.Entry<Long, Long[]> e : assignments.entrySet()) {
                Long roomId = e.getKey();
                Long[] pair = e.getValue();
                boolean[] man = isManualSlot.get(roomId);
                RoomSlotContext room = roomById.get(roomId);
                Set<String> blockedSubjs = shiftSubjectsByRoomId.getOrDefault(roomId, Set.of(room.subjectId()));

                for (int slotIdx = 0; slotIdx < 2; slotIdx++) {
                    if (man[slotIdx]) continue;
                    Long highId = pair[slotIdx];
                    if (highId == null || loadByTeacher.getOrDefault(highId, 0) < maxL) continue;
                    Long coId = pair[1 - slotIdx];

                    // Try replacing highId directly with a teacher having load <= maxL - 2
                    for (TeacherPoolRow cand : teacherPool) {
                        int candLoad = loadByTeacher.getOrDefault(cand.id(), 0);
                        if (candLoad > maxL - 2) continue;
                        if (Objects.equals(cand.id(), coId)) continue;
                        if (coId != null && teachersShareSubject(cand.id(), coId, state)) continue;
                        if (validateProctorHardConstraints(cand, room, blockedSubjs, state, null) != null) continue;

                        // Perform swap highId -> cand.id()
                        pair[slotIdx] = cand.id();
                        loadByTeacher.merge(highId, -1, Integer::sum);
                        loadByTeacher.merge(cand.id(), 1, Integer::sum);
                        removeBusyWindow(state, highId, roomId);
                        state.busyExamWindows.computeIfAbsent(cand.id(), k -> new ArrayList<>())
                                .add(new ExamBusyWindow(roomId, room.examDate(), room.shift(),
                                        room.startTime(), room.endTime()));
                        improved = true;
                        break outer;
                    }
                }
            }
            if (!improved) {
                // 2-hop augmenting swap: high -> mid -> low
                boolean swapped2 = tryTwoHopRebalance(
                        maxL, teacherPool, teacherById, assignments, isManualSlot,
                        roomById, shiftSubjectsByRoomId, loadByTeacher, state);
                if (!swapped2) break;
            }
        }

        // Persist all non-manual assignments
        for (Map.Entry<Long, Long[]> e : assignments.entrySet()) {
            Long roomId = e.getKey();
            Long[] pair = e.getValue();
            boolean[] man = isManualSlot.get(roomId);
            for (int slotIdx = 0; slotIdx < 2; slotIdx++) {
                if (!man[slotIdx] && pair[slotIdx] != null) {
                    jdbc.update("""
                            INSERT INTO exam_room_proctors (exam_room_id, proctor_slot, teacher_id, is_manual)
                            VALUES (?, ?, ?, FALSE)
                            """, roomId, slotIdx + 1, pair[slotIdx]);
                }
            }
        }

        recordAudit(p, "EXAM_PROCTORS_AUTO_ASSIGNED", sessionId.toString());
        return buildInvigilationOverview(loadSessionRow(sessionId));
    }

    private boolean tryTwoHopRebalance(
            int maxL,
            List<TeacherPoolRow> teacherPool,
            Map<Long, TeacherPoolRow> teacherById,
            Map<Long, Long[]> assignments,
            Map<Long, boolean[]> isManualSlot,
            Map<Long, RoomSlotContext> roomById,
            Map<Long, Set<String>> shiftSubjectsByRoomId,
            Map<Long, Integer> loadByTeacher,
            ProctorConstraintState state) {
        List<TeacherPoolRow> lows = teacherPool.stream()
                .filter(t -> loadByTeacher.getOrDefault(t.id(), 0) <= maxL - 2)
                .sorted(Comparator.comparingInt(t -> loadByTeacher.getOrDefault(t.id(), 0)))
                .toList();
        if (lows.isEmpty()) return false;

        for (Map.Entry<Long, Long[]> e1 : assignments.entrySet()) {
            Long r1Id = e1.getKey();
            Long[] p1 = e1.getValue();
            boolean[] m1 = isManualSlot.get(r1Id);
            RoomSlotContext r1 = roomById.get(r1Id);
            Set<String> b1 = shiftSubjectsByRoomId.getOrDefault(r1Id, Set.of(r1.subjectId()));

            for (int s1 = 0; s1 < 2; s1++) {
                if (m1[s1]) continue;
                Long highId = p1[s1];
                if (highId == null || loadByTeacher.getOrDefault(highId, 0) < maxL) continue;
                Long co1 = p1[1 - s1];

                // Find intermediate teacher mid who can take (r1, s1) and holds some (r2, s2) that a low teacher can take
                for (Map.Entry<Long, Long[]> e2 : assignments.entrySet()) {
                    Long r2Id = e2.getKey();
                    if (r2Id.equals(r1Id)) continue;
                    Long[] p2 = e2.getValue();
                    boolean[] m2 = isManualSlot.get(r2Id);
                    RoomSlotContext r2 = roomById.get(r2Id);
                    Set<String> b2 = shiftSubjectsByRoomId.getOrDefault(r2Id, Set.of(r2.subjectId()));

                    for (int s2 = 0; s2 < 2; s2++) {
                        if (m2[s2]) continue;
                        Long midId = p2[s2];
                        if (midId == null || midId.equals(highId) || Objects.equals(midId, co1)) continue;
                        TeacherPoolRow mid = teacherById.get(midId);
                        if (mid == null) continue;
                        if (co1 != null && teachersShareSubject(midId, co1, state)) continue;
                        if (validateProctorHardConstraints(mid, r1, b1, state, r2Id) != null) continue;

                        Long co2 = p2[1 - s2];
                        for (TeacherPoolRow low : lows) {
                            if (Objects.equals(low.id(), co2)) continue;
                            if (co2 != null && teachersShareSubject(low.id(), co2, state)) continue;
                            if (validateProctorHardConstraints(low, r2, b2, state, null) != null) continue;

                            // Execute 2-hop: (r2, s2): mid -> low; (r1, s1): high -> mid
                            p2[s2] = low.id();
                            p1[s1] = midId;
                            loadByTeacher.merge(highId, -1, Integer::sum);
                            loadByTeacher.merge(low.id(), 1, Integer::sum);
                            removeBusyWindow(state, highId, r1Id);
                            removeBusyWindow(state, midId, r2Id);
                            state.busyExamWindows.computeIfAbsent(midId, k -> new ArrayList<>())
                                    .add(new ExamBusyWindow(r1Id, r1.examDate(), r1.shift(), r1.startTime(), r1.endTime()));
                            state.busyExamWindows.computeIfAbsent(low.id(), k -> new ArrayList<>())
                                    .add(new ExamBusyWindow(r2Id, r2.examDate(), r2.shift(), r2.startTime(), r2.endTime()));
                            return true;
                        }
                    }
                }
            }
        }
        return false;
    }

    private static void removeBusyWindow(ProctorConstraintState state, Long teacherId, Long examRoomId) {
        List<ExamBusyWindow> list = state.busyExamWindows.get(teacherId);
        if (list != null) {
            list.removeIf(w -> Objects.equals(w.examRoomId(), examRoomId));
        }
    }

    @Transactional
    public ExamInvigilationDto updateInvigilationProctors(
            Long sessionId, Long examRoomId, UpdateInvigilationProctorsInput input, UserPrincipal p) {
        applyManualProctorUpdate(sessionId, examRoomId, input, p);
        SessionRow session = loadSessionRow(sessionId);
        return buildInvigilationOverview(session).assignments().stream()
                .filter(a -> a.examRoomId().equals(examRoomId))
                .findFirst().orElseThrow();
    }

    @Transactional
    public ExamRoomDetailDto updateRoomProctors(
            Long sessionId, Long examRoomId, UpdateInvigilationProctorsInput input, UserPrincipal p) {
        applyManualProctorUpdate(sessionId, examRoomId, input, p);
        return getRoomDetail(sessionId, examRoomId, p);
    }

    private void applyManualProctorUpdate(
            Long sessionId, Long examRoomId, UpdateInvigilationProctorsInput input, UserPrincipal p) {
        assertManager(p);
        RoomSlotContext room = loadRoomContextOrThrow(sessionId, examRoomId);
        Long p1Id = input.proctor1Id();
        Long p2Id = input.proctor2Id();
        if (p1Id == null && p2Id == null) {
            throw invalid("Vui lòng chọn ít nhất một giám thị cho phòng thi.");
        }
        if (p1Id != null && p1Id.equals(p2Id)) {
            throw new AppException(HttpStatus.CONFLICT, "PROCTOR_CONFLICT",
                    "Giám thị 1 và Giám thị 2 trong cùng phòng thi phải là hai giáo viên khác nhau.");
        }

        List<TeacherPoolRow> pool = loadEligibleTeacherPool(room.academicYearId());
        Map<Long, TeacherPoolRow> byId = pool.stream()
                .collect(Collectors.toMap(TeacherPoolRow::id, t -> t, (a, b) -> a));

        List<RoomSlotContext> allSessionRooms = loadRoomContexts(sessionId, null, null);
        Set<String> blockedSubjs = computeOverlappingSubjectsByRoom(allSessionRooms)
                .getOrDefault(examRoomId, Set.of(room.subjectId()));
        ProctorConstraintState state = loadProctorConstraintState(room.academicYearId(), room.termId(), null);

        List<Long> chosenIds = new ArrayList<>();
        if (p1Id != null) chosenIds.add(p1Id);
        if (p2Id != null) chosenIds.add(p2Id);

        for (Long tid : chosenIds) {
            TeacherPoolRow teacher = byId.get(tid);
            if (teacher == null) {
                throw invalid("Giáo viên mã #" + tid + " không nằm trong danh sách giáo viên hợp lệ để coi thi.");
            }
            String err = validateProctorHardConstraints(teacher, room, blockedSubjs, state, examRoomId);
            if (err != null) {
                throw new AppException(HttpStatus.CONFLICT, "PROCTOR_CONFLICT", err);
            }
        }

        // Condition 2: 2 proctors in the same room MUST NOT share a taught subject
        if (p1Id != null && p2Id != null && teachersShareSubject(p1Id, p2Id, state)) {
            TeacherPoolRow t1 = byId.get(p1Id);
            TeacherPoolRow t2 = byId.get(p2Id);
            throw new AppException(HttpStatus.CONFLICT, "PROCTOR_CONFLICT",
                    "Hai giám thị trong cùng phòng thi không được dạy cùng bộ môn ("
                            + t1.fullName() + " và " + t2.fullName() + ").");
        }

        jdbc.update("DELETE FROM exam_room_proctors WHERE exam_room_id = ?", examRoomId);
        String notes = blankToNull(input.notes());
        if (p1Id != null) {
            jdbc.update("""
                    INSERT INTO exam_room_proctors (exam_room_id, proctor_slot, teacher_id, is_manual, notes)
                    VALUES (?, 1, ?, TRUE, ?)
                    """, examRoomId, p1Id, notes);
        }
        if (p2Id != null) {
            jdbc.update("""
                    INSERT INTO exam_room_proctors (exam_room_id, proctor_slot, teacher_id, is_manual, notes)
                    VALUES (?, 2, ?, TRUE, ?)
                    """, examRoomId, p2Id, notes);
        }
        recordAudit(p, "EXAM_ROOM_PROCTORS_UPDATED", examRoomId.toString());
    }

    // =========================================================================
    // B.4. Nhập điểm thi, Excel Template/Import & Đồng bộ Sổ điểm TT22 (Condition 3)
    // =========================================================================

    public ExamScoreSheetDto getScoreSheet(
            Long sessionId, Long slotId, Long examRoomId, Long classId, String subjectId, UserPrincipal p) {
        assertStaffOrTeacher(p);
        SessionRow session = loadSessionRow(sessionId);

        String normSubj = blankToNull(subjectId);
        if (normSubj != null) normSubj = normSubj.toUpperCase(Locale.ROOT);

        Long resolvedSlotId = slotId;
        String resolvedSubjId = normSubj;
        String roomName = null;
        String className = null;

        if (examRoomId != null) {
            RoomSlotContext rm = loadRoomContextOrThrow(sessionId, examRoomId);
            resolvedSlotId = rm.scheduleId();
            resolvedSubjId = rm.subjectId();
            roomName = rm.roomLabel();
        } else if (slotId != null) {
            ScheduleRow sch = loadRawSchedules(sessionId).stream()
                    .filter(s -> s.id().equals(slotId))
                    .findFirst()
                    .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "EXAM_SLOT_NOT_FOUND", "Không tìm thấy ca thi."));
            resolvedSubjId = sch.subjectId();
        } else if (classId != null && resolvedSubjId != null) {
            ClassEntity cls = required(classes.findById(classId));
            className = cls.getName();
            String subjForMatch = resolvedSubjId;
            resolvedSlotId = loadRawSchedules(sessionId).stream()
                    .filter(s -> s.grade() == cls.getGradeLevel() && s.subjectId().equals(subjForMatch))
                    .map(ScheduleRow::id).findFirst().orElse(null);
        }

        if (classId != null && className == null) {
            className = classes.findById(classId).map(ClassEntity::getName).orElse(null);
        }

        List<ExamScoreEntryRowDto> rows = loadScoreSheetRows(sessionId, resolvedSlotId, examRoomId, classId, resolvedSubjId);

        if (resolvedSubjId == null && !rows.isEmpty()) {
            resolvedSubjId = jdbc.query(
                    "SELECT esch.subject_id FROM exam_candidates ec JOIN exam_schedules esch ON esch.id = ec.schedule_id WHERE ec.id = ?",
                    rs -> rs.next() ? rs.getString(1) : null, rows.getFirst().candidateId());
        }

        // Permission check for non-manager teachers: must teach at least one (classId, subjectId) in rows or requested classId
        if (!isManager(p)) {
            if (classId != null && resolvedSubjId != null) {
                if (!access.teaches(p, classId, resolvedSubjId, session.termId())) {
                    throw forbidden("Giáo viên chỉ được xem và nhập điểm thi cho lớp – môn được phân công giảng dạy.");
                }
            } else if (!rows.isEmpty() && resolvedSubjId != null) {
                String checkSubj = resolvedSubjId;
                Set<Long> rowClasses = rows.stream().map(ExamScoreEntryRowDto::classId).collect(Collectors.toSet());
                boolean teachesAny = rowClasses.stream().anyMatch(cid -> access.teaches(p, cid, checkSubj, session.termId()));
                if (!teachesAny) {
                    throw forbidden("Giáo viên không được phân công giảng dạy môn thi này tại phòng thi đã chọn.");
                }
                // Filter rows to only classes taught by this teacher
                rows = rows.stream().filter(r -> access.teaches(p, r.classId(), checkSubj, session.termId())).toList();
            }
        }

        String subjectName = resolvedSubjId == null ? "" : subjects.findById(resolvedSubjId).map(Subject::getName).orElse(resolvedSubjId);
        String evalMode = resolvedSubjId == null ? "SCORE" : subjects.findById(resolvedSubjId).map(Subject::getEvaluationMode).orElse("SCORE");

        boolean locked = false;
        if (resolvedSubjId != null && !rows.isEmpty()) {
            Set<Long> affectedClassIds = rows.stream().map(ExamScoreEntryRowDto::classId).collect(Collectors.toSet());
            Boolean anyLocked = namedJdbc.queryForObject("""
                    SELECT EXISTS (
                        SELECT 1 FROM gradebooks
                        WHERE term_id = :termId AND subject_id = :subjectId
                          AND class_id IN (:classIds)
                          AND status IN ('LOCKED', 'PUBLISHED')
                    )
                    """, new MapSqlParameterSource()
                    .addValue("termId", session.termId())
                    .addValue("subjectId", resolvedSubjId)
                    .addValue("classIds", affectedClassIds), Boolean.class);
            locked = Boolean.TRUE.equals(anyLocked);
        }

        return new ExamScoreSheetDto(
                session.id(), session.examType(), examTypeLabel(session.examType()),
                session.termId(), resolvedSlotId, examRoomId, roomName,
                classId, className,
                resolvedSubjId == null ? "" : resolvedSubjId, subjectName,
                evalMode, evaluationModeLabel(evalMode), locked, rows);
    }

    @Transactional
    public ExamRoomDetailDto saveRoomScores(Long sessionId, Long examRoomId, SaveRoomScoresInput input, UserPrincipal p) {
        assertStaffOrTeacher(p);
        RoomSlotContext room = loadRoomContextOrThrow(sessionId, examRoomId);
        boolean commentMode = "COMMENT".equals(room.evaluationMode());

        for (RoomScoreEntryInput entry : input.entries()) {
            Long candClassId = jdbc.query(
                    "SELECT class_id FROM exam_candidates WHERE id = ? AND exam_room_id = ?",
                    rs -> rs.next() ? rs.getLong(1) : null, entry.candidateId(), examRoomId);
            if (candClassId == null) {
                throw new AppException(HttpStatus.NOT_FOUND, "CANDIDATE_NOT_FOUND",
                        "Không tìm thấy thí sinh #" + entry.candidateId() + " trong phòng thi.");
            }
            if (!isManager(p) && !access.teaches(p, candClassId, room.subjectId(), room.termId())) {
                throw forbidden("Giáo viên chỉ được nhập điểm cho học sinh thuộc lớp mình phụ trách.");
            }

            String att = entry.attendanceStatus();
            BigDecimal nextScore = null;
            String nextComment = null;
            boolean makeupNeeded = false;
            String nextReason = blankToNull(entry.absenceReason());

            if ("PRESENT".equals(att)) {
                if (commentMode) {
                    if (entry.scoreValue() != null) {
                        throw invalid("Môn đánh giá bằng nhận xét không nhập điểm số.");
                    }
                    nextComment = entry.commentValue();
                } else {
                    if (entry.commentValue() != null) {
                        throw invalid("Môn tính điểm không nhập giá trị nhận xét Đạt/Chưa đạt.");
                    }
                    nextScore = entry.scoreValue() == null ? null : entry.scoreValue().setScale(1, RoundingMode.HALF_UP);
                }
            } else if ("EXCUSED".equals(att)) {
                makeupNeeded = true;
                nextReason = nonBlankOrDefault(nextReason, "Vắng kiểm tra tập trung có phép");
            } else if ("UNEXCUSED".equals(att)) {
                nextReason = nonBlankOrDefault(nextReason, "Vắng kiểm tra tập trung không phép");
            }

            jdbc.update("""
                    UPDATE exam_candidates
                    SET attendance_status = ?, absence_reason = ?, score_value = ?, comment_value = ?,
                        makeup_needed = ?, synced_to_gradebook = FALSE,
                        entered_by = ?, entered_at = CURRENT_TIMESTAMP, version = version + 1
                    WHERE id = ? AND exam_room_id = ?
                    """,
                    att, nextReason, nextScore, nextComment, makeupNeeded,
                    p.getId(), entry.candidateId(), examRoomId);
        }

        recordAudit(p, "EXAM_ROOM_SCORES_SAVED", examRoomId.toString());
        return getRoomDetail(sessionId, examRoomId, p);
    }

    @Transactional
    public SyncExamScoresResultDto syncScoresToGradebook(Long sessionId, SyncExamScoresInput input, UserPrincipal p) {
        assertStaffOrTeacher(p);
        SessionRow session = loadSessionRowForUpdate(sessionId);
        boolean overwrite = Boolean.TRUE.equals(input.overwrite());
        boolean sessionMakeup = Boolean.TRUE.equals(input.makeupAttempt());
        String gradebookColumn = "FINAL".equals(session.examType()) ? "CK" : "GK";

        record ResolvedItem(
                Long candidateId, Long studentId, String studentCode, String studentName, String sbd,
                Long classId, String className, Long scheduleId, String subjectId, String evaluationMode,
                int attempt, String absenceType, String absenceReason, BigDecimal score, String commentValue) {}

        List<ResolvedItem> resolved = new ArrayList<>(input.items().size());
        for (ExamScoreSyncItemInput it : input.items()) {
            Map<String, Object> candRow = findCandidateForScoreSync(
                    sessionId, input.slotId(), input.examRoomId(), input.classId(), input.subjectId(), it);
            if (candRow == null) {
                throw new AppException(HttpStatus.NOT_FOUND, "CANDIDATE_NOT_FOUND",
                        "Không tìm thấy hồ sơ thí sinh (studentId=" + it.studentId() + ") trong kỳ thi này.");
            }
            Long candId = ((Number) candRow.get("candidate_id")).longValue();
            Long stuId = ((Number) candRow.get("student_id")).longValue();
            Long clsId = ((Number) candRow.get("class_id")).longValue();
            Long schId = ((Number) candRow.get("schedule_id")).longValue();
            String subjId = String.valueOf(candRow.get("subject_id"));
            String evalMode = String.valueOf(candRow.get("evaluation_mode"));

            if (!isManager(p) && !access.teaches(p, clsId, subjId, session.termId())) {
                throw forbidden("Giáo viên chỉ được đồng bộ điểm cho lớp – môn mình được phân công.");
            }

            String absType = normalizeAbsenceInput(it.absenceType());
            int attempt = (it.attempt() != null) ? it.attempt() : (sessionMakeup ? 2 : 1);
            BigDecimal scoreVal = null;
            String commentVal = null;
            if ("NONE".equals(absType)) {
                if ("COMMENT".equals(evalMode)) {
                    if (it.score() != null) {
                        throw invalid("Môn nhận xét không nhập điểm số.");
                    }
                    commentVal = it.commentValue() == null ? null : it.commentValue().trim().toUpperCase(Locale.ROOT);
                } else {
                    if (it.commentValue() != null) {
                        throw invalid("Môn tính điểm không nhập nhận xét.");
                    }
                    if (it.score() != null) {
                        if (it.score().compareTo(BigDecimal.ZERO) < 0 || it.score().compareTo(BigDecimal.TEN) > 0) {
                            throw invalid("Điểm thi phải nằm trong khoảng 0,0 đến 10,0.");
                        }
                        scoreVal = it.score().setScale(1, RoundingMode.HALF_UP);
                    }
                }
            }

            resolved.add(new ResolvedItem(
                    candId, stuId,
                    String.valueOf(candRow.get("student_code")),
                    String.valueOf(candRow.get("full_name")),
                    String.valueOf(candRow.get("registration_no")),
                    clsId, String.valueOf(candRow.get("class_name")),
                    schId, subjId, evalMode, attempt, absType,
                    blankToNull(it.absenceReason()), scoreVal, commentVal));
        }

        // Group by (classId, subjectId)
        Map<String, List<ResolvedItem>> byClassSubj = new LinkedHashMap<>();
        for (ResolvedItem ri : resolved) {
            byClassSubj.computeIfAbsent(ri.classId() + ":" + ri.subjectId(), k -> new ArrayList<>()).add(ri);
        }

        Term term = required(terms.findById(session.termId()));

        // Pass 1: Verify NO affected gradebook is LOCKED or PUBLISHED
        for (String csKey : byClassSubj.keySet()) {
            String[] parts = csKey.split(":");
            Long cid = Long.parseLong(parts[0]);
            String sid = parts[1];
            String gbStatus = jdbc.query(
                    "SELECT status FROM gradebooks WHERE class_id = ? AND term_id = ? AND subject_id = ? FOR UPDATE",
                    rs -> rs.next() ? rs.getString(1) : null, cid, term.getId(), sid);
            if ("LOCKED".equals(gbStatus) || "PUBLISHED".equals(gbStatus)) {
                ClassEntity cls = required(classes.findById(cid));
                Subject subj = required(subjects.findById(sid));
                throw new AppException(HttpStatus.CONFLICT, "GRADEBOOK_LOCKED",
                        "Sổ điểm lớp " + cls.getName() + " môn " + subj.getName()
                                + " đã khóa hoặc công bố, không thể đồng bộ điểm thi tập trung.");
            }
        }

        // Pass 2: Validate makeup attempt eligibility (attempt=2 requires attempt=1 EXCUSED)
        // and detect overwrite conflicts when overwrite=false
        List<ScoreSyncConflictDto> conflicts = new ArrayList<>();
        int syncedCount = 0;
        int makeupMarkedCount = 0;
        int affectedGradebooks = 0;
        Instant now = Instant.now();

        for (Map.Entry<String, List<ResolvedItem>> entry : byClassSubj.entrySet()) {
            List<ResolvedItem> batch = entry.getValue();
            Long cid = batch.getFirst().classId();
            String sid = batch.getFirst().subjectId();
            ClassEntity schoolClass = required(classes.findById(cid));
            Subject subject = required(subjects.findById(sid));
            Assessment periodicAssessment = ensureGradebookAndPeriodicAssessment(
                    schoolClass, term, subject, session.examType());

            List<Score> savedForRecompute = new ArrayList<>();
            boolean gradebookTouched = false;

            for (ResolvedItem item : batch) {
                Student student = required(students.findById(item.studentId()));

                if (item.attempt() == 2) {
                    // Condition 3: Thi bù chỉ ghi attempt=2 khi L1 = vắng có phép (EXCUSED)
                    Optional<Score> l1Opt = scores.findByAssessmentIdAndStudentIdAndAttempt(
                            periodicAssessment.getId(), student.getId(), (short) 1);
                    if (l1Opt.isEmpty() || !"EXCUSED".equals(l1Opt.get().getAbsenceType())) {
                        throw new AppException(HttpStatus.CONFLICT, "MAKEUP_NOT_ELIGIBLE",
                                "Học sinh " + item.studentName() + " (" + item.studentCode()
                                        + ") chỉ được nhập điểm thi bù lần 2 khi lần 1 đang ở trạng thái vắng có phép.");
                    }
                    if (!"NONE".equals(item.absenceType())) {
                        throw invalid("Điểm thi bù lần 2 phải là điểm/nhận xét dự thi hợp lệ.");
                    }
                    if (("SCORE".equals(item.evaluationMode()) && item.score() == null)
                            || ("COMMENT".equals(item.evaluationMode()) && item.commentValue() == null)) {
                        continue;
                    }

                    Optional<Score> existingL2 = scores.findByAssessmentIdAndStudentIdAndAttempt(
                            periodicAssessment.getId(), student.getId(), (short) 2);
                    if (existingL2.isPresent() && isScoreRowDifferent(existingL2.get(), item.score(), item.commentValue(), "NONE") && !overwrite) {
                        conflicts.add(buildConflictDto(item.studentId(), item.studentCode(), item.studentName(), item.sbd(),
                                item.classId(), item.className(), item.subjectId(),
                                item.score(), item.commentValue(), "NONE", existingL2.get()));
                        continue;
                    }

                    Score l2 = existingL2.orElseGet(() -> Score.builder()
                            .assessment(periodicAssessment).student(student).attempt((short) 2).build());
                    l2.setAbsenceType("NONE");
                    l2.setAbsenceReason(null);
                    l2.setValue("SCORE".equals(item.evaluationMode()) ? item.score() : null);
                    l2.setCommentValue("COMMENT".equals(item.evaluationMode()) ? item.commentValue() : null);
                    l2.setEnteredBy(p.getId());
                    l2.setEnteredAt(now);
                    savedForRecompute.add(scores.save(l2));
                    gradebookTouched = true;
                    syncedCount++;

                    jdbc.update("""
                            UPDATE exam_candidates
                            SET makeup_needed = FALSE, synced_to_gradebook = TRUE, synced_at = CURRENT_TIMESTAMP,
                                entered_by = ?, entered_at = CURRENT_TIMESTAMP, version = version + 1
                            WHERE id = ?
                            """, p.getId(), item.candidateId());
                    continue;
                }

                // Regular attempt = 1 sync
                if ("NONE".equals(item.absenceType()) && item.score() == null && item.commentValue() == null) {
                    continue;
                }

                Optional<Score> existingL1 = scores.findByAssessmentIdAndStudentIdAndAttempt(
                        periodicAssessment.getId(), student.getId(), (short) 1);

                // Condition 3: If gradebook cell already has a DIFFERENT recorded value and overwrite != true -> report conflict & skip
                if (existingL1.isPresent()
                        && hasExistingGradebookValue(existingL1.get())
                        && isScoreRowDifferent(existingL1.get(), item.score(), item.commentValue(), item.absenceType())
                        && !overwrite) {
                    conflicts.add(buildConflictDto(item.studentId(), item.studentCode(), item.studentName(), item.sbd(),
                            item.classId(), item.className(), item.subjectId(),
                            item.score(), item.commentValue(), item.absenceType(), existingL1.get()));
                    continue;
                }

                // Update exam_candidates first
                String attStatus = toCandidateAttendanceStatus(item.absenceType());
                boolean makeupFlag = "EXCUSED".equals(item.absenceType());
                String reason = "NONE".equals(item.absenceType()) ? null
                        : nonBlankOrDefault(item.absenceReason(),
                        "EXCUSED".equals(item.absenceType()) ? "Vắng kiểm tra tập trung có phép" : "Vắng kiểm tra tập trung không phép");

                jdbc.update("""
                        UPDATE exam_candidates
                        SET attendance_status = ?, absence_reason = ?, score_value = ?, comment_value = ?,
                            makeup_needed = ?, synced_to_gradebook = TRUE, synced_at = CURRENT_TIMESTAMP,
                            entered_by = ?, entered_at = CURRENT_TIMESTAMP, version = version + 1
                        WHERE id = ?
                        """,
                        attStatus, reason,
                        "NONE".equals(item.absenceType()) ? item.score() : null,
                        "NONE".equals(item.absenceType()) ? item.commentValue() : null,
                        makeupFlag, p.getId(), item.candidateId());

                // Upsert scores attempt = 1 (respect V28 ck_score_absent: value/comment_value MUST be NULL when absence_type <> 'NONE')
                Score sc = existingL1.orElseGet(() -> Score.builder()
                        .assessment(periodicAssessment).student(student).attempt((short) 1).build());
                if ("NONE".equals(item.absenceType())) {
                    sc.setAbsenceType("NONE");
                    sc.setAbsenceReason(null);
                    sc.setValue("SCORE".equals(item.evaluationMode()) ? item.score() : null);
                    sc.setCommentValue("COMMENT".equals(item.evaluationMode()) ? item.commentValue() : null);
                    scores.findByAssessmentIdAndStudentIdAndAttempt(periodicAssessment.getId(), student.getId(), (short) 2)
                            .ifPresent(scores::delete);
                } else if ("EXCUSED".equals(item.absenceType())) {
                    sc.setAbsenceType("EXCUSED");
                    sc.setAbsenceReason(reason);
                    sc.setValue(null);
                    sc.setCommentValue(null);
                    makeupMarkedCount++;
                } else {
                    sc.setAbsenceType("UNEXCUSED");
                    sc.setAbsenceReason(reason);
                    sc.setValue(null);
                    sc.setCommentValue(null);
                    scores.findByAssessmentIdAndStudentIdAndAttempt(periodicAssessment.getId(), student.getId(), (short) 2)
                            .ifPresent(scores::delete);
                }
                sc.setEnteredBy(p.getId());
                sc.setEnteredAt(now);
                savedForRecompute.add(scores.save(sc));
                gradebookTouched = true;
                syncedCount++;
            }

            if (gradebookTouched) {
                scores.flush();
                jdbc.update("""
                        UPDATE gradebooks SET version = version + 1
                        WHERE class_id = ? AND term_id = ? AND subject_id = ?
                        """, cid, term.getId(), sid);
                for (Score sc : savedForRecompute) {
                    tt22Grading.onScoreUpdatedAfterLock(sc, p);
                }
                affectedGradebooks++;
            }
        }

        if (syncedCount > 0) {
            Boolean remainingUnsynced = jdbc.queryForObject("""
                    SELECT EXISTS (SELECT 1 FROM exam_candidates WHERE session_id = ? AND synced_to_gradebook = FALSE)
                    """, Boolean.class, sessionId);
            if (!Boolean.TRUE.equals(remainingUnsynced)) {
                jdbc.update("UPDATE exam_sessions SET status = 'COMPLETED', version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                        sessionId);
            }
            String payload = "{\"syncedCount\":" + syncedCount + ",\"conflicts\":" + conflicts.size()
                    + ",\"makeupMarkedCount\":" + makeupMarkedCount + ",\"overwrite\":" + overwrite + "}";
            audit.record(p.getId().toString(), "USER", "EXAM_SCORES_SYNCED_TO_GRADEBOOK", "EXAM_SESSION",
                    sessionId.toString(), null, null, payload, "SUCCESS");
        }

        List<ExamScoreEntryRowDto> refreshedRows = loadScoreSheetRows(
                sessionId, input.slotId(), input.examRoomId(), input.classId(),
                blankToNull(input.subjectId()) != null ? input.subjectId().trim().toUpperCase(Locale.ROOT) : null);

        boolean needsConfirm = !conflicts.isEmpty();
        return new SyncExamScoresResultDto(
                syncedCount, conflicts.size(), conflicts.size(),
                needsConfirm, needsConfirm, conflicts, conflicts,
                makeupMarkedCount, makeupMarkedCount, affectedGradebooks,
                gradebookColumn, refreshedRows);
    }

    @Transactional
    public SyncExamScoresResultDto syncSavedCandidatesToGradebook(
            Long sessionId, Long scheduleId, boolean overwrite, UserPrincipal p) {
        assertManager(p);
        loadSessionRow(sessionId);
        List<ExamScoreSyncItemInput> items = namedJdbc.query("""
                SELECT ec.id, ec.student_id, ec.class_id, ec.score_value, ec.comment_value,
                       ec.attendance_status, ec.absence_reason
                FROM exam_candidates ec
                WHERE ec.session_id = :sessionId
                  AND (CAST(:scheduleId AS BIGINT) IS NULL OR ec.schedule_id = :scheduleId)
                  AND (ec.attendance_status IN ('EXCUSED', 'UNEXCUSED')
                       OR (ec.attendance_status = 'PRESENT' AND (ec.score_value IS NOT NULL OR ec.comment_value IS NOT NULL)))
                ORDER BY ec.class_id ASC, ec.student_id ASC
                """, new MapSqlParameterSource()
                .addValue("sessionId", sessionId)
                .addValue("scheduleId", scheduleId),
                (rs, i) -> new ExamScoreSyncItemInput(
                        rs.getLong(1), rs.getLong(2), rs.getLong(3), 1,
                        rs.getBigDecimal(4), rs.getString(5),
                        toScoreAbsenceType(rs.getString(6)), rs.getString(7)));
        if (items.isEmpty()) {
            SessionRow s = loadSessionRow(sessionId);
            return new SyncExamScoresResultDto(0, 0, 0, false, false, List.of(), List.of(), 0, 0, 0,
                    "FINAL".equals(s.examType()) ? "CK" : "GK", List.of());
        }
        return syncScoresToGradebook(sessionId,
                new SyncExamScoresInput(scheduleId, null, null, null, overwrite, false, items), p);
    }

    private static boolean hasExistingGradebookValue(Score existing) {
        return existing.getValue() != null
                || existing.getCommentValue() != null
                || (existing.getAbsenceType() != null && !"NONE".equals(existing.getAbsenceType()));
    }

    private static boolean isScoreRowDifferent(Score existing, BigDecimal newScore, String newComment, String newAbsenceType) {
        String exAbs = existing.getAbsenceType() == null ? "NONE" : existing.getAbsenceType();
        if (!exAbs.equals(newAbsenceType)) return true;
        if (!"NONE".equals(newAbsenceType)) return false;
        if (existing.getValue() != null || newScore != null) {
            if (existing.getValue() == null || newScore == null) return true;
            if (existing.getValue().compareTo(newScore) != 0) return true;
        }
        return !Objects.equals(existing.getCommentValue(), newComment);
    }

    private Map<String, Object> findCandidateForScoreSync(
            Long sessionId, Long slotId, Long examRoomId, Long classId, String subjectId, ExamScoreSyncItemInput it) {
        String normSubj = blankToNull(subjectId) == null ? null : subjectId.trim().toUpperCase(Locale.ROOT);
        if (it.candidateId() != null) {
            List<Map<String, Object>> list = jdbc.queryForList("""
                    SELECT ec.id AS candidate_id, ec.student_id, st.student_code, u.full_name, ec.registration_no,
                           ec.class_id, c.name AS class_name, ec.schedule_id, esch.subject_id, s.evaluation_mode
                    FROM exam_candidates ec
                    JOIN students st ON st.id = ec.student_id
                    JOIN users u ON u.id = st.id
                    JOIN classes c ON c.id = ec.class_id
                    JOIN exam_schedules esch ON esch.id = ec.schedule_id
                    JOIN subjects s ON s.id = esch.subject_id
                    WHERE ec.id = ? AND ec.session_id = ?
                    LIMIT 1
                    """, it.candidateId(), sessionId);
            if (!list.isEmpty()) return list.getFirst();
        }
        Long effClassId = it.classId() != null ? it.classId() : classId;
        List<Map<String, Object>> list = namedJdbc.queryForList("""
                SELECT ec.id AS candidate_id, ec.student_id, st.student_code, u.full_name, ec.registration_no,
                       ec.class_id, c.name AS class_name, ec.schedule_id, esch.subject_id, s.evaluation_mode
                FROM exam_candidates ec
                JOIN students st ON st.id = ec.student_id
                JOIN users u ON u.id = st.id
                JOIN classes c ON c.id = ec.class_id
                JOIN exam_schedules esch ON esch.id = ec.schedule_id
                JOIN subjects s ON s.id = esch.subject_id
                WHERE ec.session_id = :sessionId
                  AND ec.student_id = :studentId
                  AND (CAST(:slotId AS BIGINT) IS NULL OR ec.schedule_id = :slotId)
                  AND (CAST(:examRoomId AS BIGINT) IS NULL OR ec.exam_room_id = :examRoomId)
                  AND (CAST(:classId AS BIGINT) IS NULL OR ec.class_id = :classId)
                  AND (CAST(:subjectId AS VARCHAR) IS NULL OR esch.subject_id = :subjectId)
                ORDER BY ec.id ASC
                LIMIT 1
                """, new MapSqlParameterSource()
                .addValue("sessionId", sessionId)
                .addValue("studentId", it.studentId())
                .addValue("slotId", slotId)
                .addValue("examRoomId", examRoomId)
                .addValue("classId", effClassId)
                .addValue("subjectId", normSubj));
        return list.isEmpty() ? null : list.getFirst();
    }

    // Overload using explicit parameters for buildConflictDto
    private ScoreSyncConflictDto buildConflictDto(
            Long studentId, String studentCode, String studentName, String sbd,
            Long classId, String className, String subjectId,
            BigDecimal newScore, String newComment, String newAbs, Score existing) {
        String exAbs = existing.getAbsenceType() == null ? "NONE" : existing.getAbsenceType();
        return new ScoreSyncConflictDto(
                studentId, studentCode, studentName, sbd, classId, className, subjectId,
                existing.getValue(), existing.getCommentValue(), exAbs, absenceTypeLabel(exAbs),
                formatDisplayScore(existing.getValue(), existing.getCommentValue(), exAbs),
                newScore, newComment, newAbs, absenceTypeLabel(newAbs),
                formatDisplayScore(newScore, newComment, newAbs));
    }

    // =========================================================================
    // Excel Template, Import Preview & Confirm for Exam Scores
    // =========================================================================

    public ResponseEntity<byte[]> exportScoreTemplateExcel(
            Long sessionId, Long slotId, Long examRoomId, Long classId, String subjectId, UserPrincipal p) {
        ExamScoreSheetDto sheetDto = getScoreSheet(sessionId, slotId, examRoomId, classId, subjectId, p);
        SessionRow session = loadSessionRow(sessionId);
        boolean commentMode = "COMMENT".equals(sheetDto.evaluationMode());

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);
            Sheet sh = wb.createSheet("Diem thi tap trung");

            ExcelStyleKit.setText(sh.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
            ExcelStyleKit.setText(sh.createRow(1), 0,
                    "MẪU NHẬP ĐIỂM KỲ THI TẬP TRUNG — " + session.name().toUpperCase(Locale.ROOT), styles.titleHeader());
            ExcelStyleKit.setText(sh.createRow(2), 0,
                    "Môn: " + sheetDto.subjectName() + " (" + sheetDto.subjectId() + ")"
                            + (sheetDto.roomName() != null ? " | " + sheetDto.roomName() : "")
                            + (sheetDto.className() != null ? " | Lớp: " + sheetDto.className() : ""),
                    styles.metaText());
            ExcelStyleKit.setText(sh.createRow(3), 0,
                    commentMode
                            ? "Quy ước: cột Điểm/Nhận xét nhập DAT (Đạt) hoặc CHUA_DAT (Chưa đạt); cột Vắng nhập NONE / EXCUSED (vắng có phép) / UNEXCUSED (vắng không phép)."
                            : "Quy ước: cột Điểm nhập số từ 0.0 đến 10.0; cột Vắng nhập NONE (Có mặt) / EXCUSED (Vắng có phép) / UNEXCUSED (Vắng không phép).",
                    styles.noteItalic());

            Row head = sh.createRow(5);
            head.setHeightInPoints(25f);
            String[] cols = {"STT", "SBD", "Mã HS", "Họ và tên", "Lớp",
                    commentMode ? "Nhận xét (DAT/CHUA_DAT)" : "Điểm thi (0-10)",
                    "Vắng (NONE/EXCUSED/UNEXCUSED)", "Lý do vắng"};
            for (int c = 0; c < cols.length; c++) {
                ExcelStyleKit.setText(head, c, cols[c], styles.tableHeader());
            }

            int r = 6;
            int stt = 1;
            for (ExamScoreEntryRowDto rowDto : sheetDto.rows()) {
                Row dr = sh.createRow(r++);
                ExcelStyleKit.setInt(dr, 0, stt++, styles.integerCell());
                ExcelStyleKit.setText(dr, 1, rowDto.sbd(), styles.centerText());
                ExcelStyleKit.setText(dr, 2, rowDto.studentCode(), styles.centerText());
                ExcelStyleKit.setText(dr, 3, rowDto.studentName(), styles.leftText());
                ExcelStyleKit.setText(dr, 4, rowDto.className(), styles.centerText());
                if (commentMode) {
                    ExcelStyleKit.setText(dr, 5, rowDto.commentValue() == null ? "" : rowDto.commentValue(), styles.centerText());
                } else {
                    ExcelStyleKit.setDecimal(dr, 5, rowDto.score(), styles.numberOneDec());
                }
                ExcelStyleKit.setText(dr, 6, rowDto.absenceType(), styles.centerText());
                ExcelStyleKit.setText(dr, 7, rowDto.absenceReason() == null ? "" : rowDto.absenceReason(), styles.leftText());
            }

            int[] widths = {6, 12, 16, 28, 10, 22, 26, 28};
            for (int i = 0; i < widths.length; i++) {
                sh.setColumnWidth(i, widths[i] * 256);
            }
            return ExcelStyleKit.toXlsxResponse(wb, "mau-diem-thi-" + session.code());
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED",
                    "Không thể tạo tệp mẫu nhập điểm thi.");
        }
    }

    public ExamScoreImportPreviewDto previewScoreImportExcel(
            Long sessionId, Long slotId, Long examRoomId, Long classId, String subjectId,
            MultipartFile file, UserPrincipal p) {
        byte[] bytes = ExcelStyleKit.readUploadedBytes(file);
        ParsedScoreImport parsed = parseScoreImportWorkbook(sessionId, slotId, examRoomId, classId, subjectId, bytes, p);
        return parsed.preview();
    }

    @Transactional
    public ExamScoreImportConfirmResultDto confirmScoreImportExcel(
            Long sessionId, Long slotId, Long examRoomId, Long classId, String subjectId,
            String previewToken, Boolean overwrite, MultipartFile file, UserPrincipal p) {
        byte[] bytes = ExcelStyleKit.readUploadedBytes(file);
        ParsedScoreImport parsed = parseScoreImportWorkbook(sessionId, slotId, examRoomId, classId, subjectId, bytes, p);
        ExamScoreImportPreviewDto preview = parsed.preview();
        ExcelStyleKit.verifyPreviewToken(preview.previewToken(), previewToken);
        if (!preview.canImport() || !preview.valid()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "EXCEL_VALIDATION_FAILED",
                    "Tệp Excel chứa lỗi dữ liệu, vui lòng sửa lỗi theo bảng xem trước trước khi xác nhận.");
        }
        if (parsed.items().isEmpty()) {
            throw invalid("Tệp Excel không có dòng điểm hợp lệ nào để nhập.");
        }

        boolean effOverwrite = overwrite == null || Boolean.TRUE.equals(overwrite);
        SyncExamScoresResultDto syncRes = syncScoresToGradebook(
                sessionId,
                new SyncExamScoresInput(slotId, examRoomId, classId, subjectId, effOverwrite, false, parsed.items()),
                p);
        return new ExamScoreImportConfirmResultDto(
                parsed.items().size(), syncRes.syncedCount(), syncRes.makeupMarkedCount(),
                syncRes.gradebookColumn(), syncRes.rows());
    }

    private record ParsedScoreImport(ExamScoreImportPreviewDto preview, List<ExamScoreSyncItemInput> items) {}

    private ParsedScoreImport parseScoreImportWorkbook(
            Long sessionId, Long slotId, Long examRoomId, Long classId, String subjectId,
            byte[] bytes, UserPrincipal p) {
        ExamScoreSheetDto sheetDto = getScoreSheet(sessionId, slotId, examRoomId, classId, subjectId, p);
        SessionRow session = loadSessionRow(sessionId);
        boolean commentMode = "COMMENT".equals(sheetDto.evaluationMode());

        Map<String, ExamScoreEntryRowDto> bySbd = new HashMap<>();
        Map<String, ExamScoreEntryRowDto> byStuCode = new HashMap<>();
        for (ExamScoreEntryRowDto r : sheetDto.rows()) {
            if (r.sbd() != null) bySbd.put(r.sbd().trim().toUpperCase(Locale.ROOT), r);
            if (r.studentCode() != null) byStuCode.put(r.studentCode().trim().toUpperCase(Locale.ROOT), r);
        }

        List<String> fileErrors = new ArrayList<>();
        if (sheetDto.locked()) {
            fileErrors.add("Sổ điểm bộ môn đã khóa hoặc công bố, không thể nhập và đồng bộ điểm.");
        }

        List<ExamScoreImportPreviewRowDto> previewRows = new ArrayList<>();
        List<ExamScoreSyncItemInput> items = new ArrayList<>();
        int validCount = 0;
        int errorCount = 0;

        try (XSSFWorkbook wb = ExcelStyleKit.openXlsx(bytes)) {
            Sheet sh = wb.getNumberOfSheets() > 0 ? wb.getSheetAt(0) : null;
            if (sh == null) {
                fileErrors.add("Tệp Excel không có trang tính hợp lệ.");
            } else {
                FormulaEvaluator eval = wb.getCreationHelper().createFormulaEvaluator();
                int headerRowIdx = -1;
                for (int r = 0; r <= Math.min(10, sh.getLastRowNum()); r++) {
                    Row row = sh.getRow(r);
                    if (row == null) continue;
                    String c1 = ExcelStyleKit.readCellString(row.getCell(1), eval).toUpperCase(Locale.ROOT);
                    String c2 = ExcelStyleKit.readCellString(row.getCell(2), eval).toUpperCase(Locale.ROOT);
                    if (c1.contains("SBD") || c2.contains("MÃ HS") || c2.contains("MA HS")) {
                        headerRowIdx = r;
                        break;
                    }
                }
                if (headerRowIdx < 0) {
                    fileErrors.add("Không tìm thấy dòng tiêu đề cột (SBD / Mã HS) trong tệp Excel.");
                } else {
                    Set<Long> seenCandIds = new HashSet<>();
                    for (int r = headerRowIdx + 1; r <= sh.getLastRowNum(); r++) {
                        Row row = sh.getRow(r);
                        if (ExcelStyleKit.isRowBlank(row, 7, eval)) continue;
                        int excelRowNum = r + 1;
                        String sbd = ExcelStyleKit.readCellString(row.getCell(1), eval).trim();
                        String stuCode = ExcelStyleKit.readCellString(row.getCell(2), eval).trim();
                        String valStr = ExcelStyleKit.readCellString(row.getCell(5), eval).trim();
                        String absStr = ExcelStyleKit.readCellString(row.getCell(6), eval).trim();
                        String absReason = ExcelStyleKit.readCellString(row.getCell(7), eval).trim();

                        List<String> errs = new ArrayList<>();
                        ExamScoreEntryRowDto matched = null;
                        if (!sbd.isEmpty()) matched = bySbd.get(sbd.toUpperCase(Locale.ROOT));
                        if (matched == null && !stuCode.isEmpty()) matched = byStuCode.get(stuCode.toUpperCase(Locale.ROOT));
                        if (matched == null) {
                            errs.add("Không tìm thấy thí sinh có SBD/Mã HS phù hợp trong phạm vi nhập điểm.");
                        } else if (!seenCandIds.add(matched.candidateId())) {
                            errs.add("Thí sinh bị trùng dòng trong tệp Excel.");
                        }

                        String normAbs = "NONE";
                        if (!absStr.isEmpty()) {
                            String up = absStr.toUpperCase(Locale.ROOT);
                            if (up.equals("NONE") || up.equals("PRESENT") || up.equals("CÓ MẶT") || up.equals("CO MAT")) {
                                normAbs = "NONE";
                            } else if (up.equals("EXCUSED") || up.equals("CP") || up.equals("P") || up.equals("V (P)") || up.contains("CÓ PHÉP")) {
                                normAbs = "EXCUSED";
                            } else if (up.equals("UNEXCUSED") || up.equals("KP") || up.equals("K") || up.equals("V (K)") || up.contains("KHÔNG PHÉP")) {
                                normAbs = "UNEXCUSED";
                            } else {
                                errs.add("Trạng thái vắng không hợp lệ: " + absStr);
                            }
                        }

                        BigDecimal parsedScore = null;
                        String parsedComment = null;
                        if ("NONE".equals(normAbs) && !valStr.isEmpty()) {
                            if (commentMode) {
                                String up = valStr.toUpperCase(Locale.ROOT);
                                if (up.equals("DAT") || up.equals("Đ") || up.equals("ĐẠT")) parsedComment = "DAT";
                                else if (up.equals("CHUA_DAT") || up.equals("CĐ") || up.equals("CHƯA ĐẠT")) parsedComment = "CHUA_DAT";
                                else errs.add("Giá trị nhận xét không hợp lệ (nhập DAT hoặc CHUA_DAT): " + valStr);
                            } else {
                                try {
                                    BigDecimal bd = new BigDecimal(valStr.replace(',', '.')).setScale(1, RoundingMode.HALF_UP);
                                    if (bd.compareTo(BigDecimal.ZERO) < 0 || bd.compareTo(BigDecimal.TEN) > 0) {
                                        errs.add("Điểm phải nằm trong khoảng 0,0 đến 10,0.");
                                    } else {
                                        parsedScore = bd;
                                    }
                                } catch (NumberFormatException ex) {
                                    errs.add("Điểm số không hợp lệ: " + valStr);
                                }
                            }
                        }

                        boolean rowValid = errs.isEmpty();
                        if (rowValid) validCount++; else errorCount++;
                        boolean changed = matched != null && (
                                !Objects.equals(matched.absenceType(), normAbs)
                                        || !Objects.equals(matched.commentValue(), parsedComment)
                                        || (parsedScore == null ? matched.score() != null
                                        : (matched.score() == null || matched.score().compareTo(parsedScore) != 0)));

                        previewRows.add(new ExamScoreImportPreviewRowDto(
                                excelRowNum,
                                matched == null ? null : matched.candidateId(),
                                matched == null ? null : matched.studentId(),
                                matched != null ? matched.sbd() : sbd,
                                matched != null ? matched.studentCode() : stuCode,
                                matched == null ? null : matched.studentName(),
                                matched == null ? null : matched.className(),
                                parsedScore, parsedComment, normAbs, absenceTypeLabel(normAbs),
                                blankToNull(absReason), rowValid, changed, errs));

                        if (rowValid && matched != null
                                && (!"NONE".equals(normAbs) || parsedScore != null || parsedComment != null)) {
                            items.add(new ExamScoreSyncItemInput(
                                    matched.candidateId(), matched.studentId(), matched.classId(), 1,
                                    parsedScore, parsedComment, normAbs, blankToNull(absReason)));
                        }
                    }
                }
            }
        } catch (IOException ex) {
            fileErrors.add("Không thể đọc tệp Excel tải lên.");
        }

        boolean allValid = fileErrors.isEmpty() && errorCount == 0 && !previewRows.isEmpty();
        String ctx = "EXAM_SCORE_IMPORT:" + sessionId + ":" + slotId + ":" + examRoomId + ":" + classId + ":" + subjectId + ":" + session.version();
        String token = ExcelStyleKit.sha256Hex(ctx, bytes);

        ExamScoreImportPreviewDto previewDto = new ExamScoreImportPreviewDto(
                allValid, allValid, token, session.version(),
                previewRows.size(), validCount, errorCount, fileErrors, previewRows);
        return new ParsedScoreImport(previewDto, items);
    }

    // =========================================================================
    // Excel Exports: Exam Rooms & Proctors
    // =========================================================================

    public ResponseEntity<byte[]> exportRoomsExcel(Long sessionId, Long scheduleId, Integer grade, UserPrincipal p) {
        assertManager(p);
        SessionRow session = loadSessionRow(sessionId);
        List<RoomSlotContext> rooms = loadRoomContexts(sessionId, scheduleId, grade);
        if (rooms.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "EXAM_ROOMS_NOT_FOUND",
                    "Chưa có dữ liệu phòng thi để xuất tệp Excel.");
        }

        List<Long> roomIds = rooms.stream().map(RoomSlotContext::examRoomId).toList();
        Map<Long, List<ExamProctorDto>> proctorsByRoom = loadProctorsByRoomIds(roomIds);

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);
            Sheet summary = wb.createSheet("Tong hop phong thi");
            summary.getPrintSetup().setLandscape(true);

            ExcelStyleKit.setText(summary.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
            ExcelStyleKit.setText(summary.createRow(1), 0,
                    "DANH SÁCH TỔNG HỢP PHÒNG THI — " + session.name().toUpperCase(Locale.ROOT), styles.titleHeader());
            ExcelStyleKit.setText(summary.createRow(2), 0,
                    "Loại kỳ thi: " + examTypeLabel(session.examType())
                            + " | Học kỳ: " + session.termName() + " (" + session.academicYearName() + ")"
                            + " | Tổng số phòng thi: " + rooms.size(), styles.metaText());

            Row sHead = summary.createRow(4);
            sHead.setHeightInPoints(26f);
            String[] sCols = {
                    "STT", "Ngày thi", "Ca thi", "Khung giờ", "Khối", "Môn thi",
                    "Phòng thi", "Phòng vật lý", "Sĩ số", "SBD từ – đến", "Giám thị 1", "Giám thị 2"
            };
            for (int c = 0; c < sCols.length; c++) ExcelStyleKit.setText(sHead, c, sCols[c], styles.tableHeader());

            int sr = 5, stt = 1;
            for (RoomSlotContext rm : rooms) {
                List<ExamCandidateDto> cands = loadRoomCandidates(rm.examRoomId(), rm.subjectId(), rm.termId(), rm.grade(), p);
                List<ExamProctorDto> prs = proctorsByRoom.getOrDefault(rm.examRoomId(), List.of());
                String gt1 = prs.stream().filter(x -> x.proctorSlot() == 1).map(ExamProctorDto::teacherName).findFirst().orElse("—");
                String gt2 = prs.stream().filter(x -> x.proctorSlot() == 2).map(ExamProctorDto::teacherName).findFirst().orElse("—");
                String sbdRange = cands.isEmpty() ? "—"
                        : cands.getFirst().registrationNo() + " – " + cands.getLast().registrationNo();

                Row row = summary.createRow(sr++);
                ExcelStyleKit.setInt(row, 0, stt++, styles.integerCell());
                ExcelStyleKit.setText(row, 1, rm.examDate().toString(), styles.centerText());
                ExcelStyleKit.setText(row, 2, shiftLabel(rm.shift()), styles.centerText());
                ExcelStyleKit.setText(row, 3, TIME_FMT.format(rm.startTime()) + " - " + TIME_FMT.format(rm.endTime()), styles.centerText());
                ExcelStyleKit.setInt(row, 4, rm.grade(), styles.integerCell());
                ExcelStyleKit.setText(row, 5, rm.subjectName(), styles.leftText());
                ExcelStyleKit.setText(row, 6, rm.roomLabel(), styles.leftText());
                ExcelStyleKit.setText(row, 7, rm.roomCode(), styles.centerText());
                ExcelStyleKit.setInt(row, 8, cands.size(), styles.integerCell());
                ExcelStyleKit.setText(row, 9, sbdRange, styles.centerText());
                ExcelStyleKit.setText(row, 10, gt1, styles.leftText());
                ExcelStyleKit.setText(row, 11, gt2, styles.leftText());

                String rawSheetName = "K" + rm.grade() + "-" + rm.subjectId() + "-P" + String.format("%02d", rm.roomOrder());
                Sheet door = wb.createSheet(ExcelStyleKit.safeSheetName(wb, rawSheetName));
                door.getPrintSetup().setPaperSize(PrintSetup.A4_PAPERSIZE);

                ExcelStyleKit.setText(door.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
                ExcelStyleKit.setText(door.createRow(1), 0,
                        "DANH SÁCH NIÊM YẾT PHÒNG THI & SƠ ĐỒ CHỖ NGỒI — " + rm.roomLabel().toUpperCase(Locale.ROOT), styles.titleHeader());
                ExcelStyleKit.setText(door.createRow(2), 0,
                        "Môn thi: " + rm.subjectName() + " (Khối " + rm.grade() + ") | Ngày: " + rm.examDate()
                                + " | " + shiftLabel(rm.shift()) + " (" + TIME_FMT.format(rm.startTime()) + " - " + TIME_FMT.format(rm.endTime()) + ")",
                        styles.metaText());
                ExcelStyleKit.setText(door.createRow(3), 0,
                        "Giám thị 1: " + gt1 + " | Giám thị 2: " + gt2 + " | Sĩ số: " + cands.size() + "/" + rm.maxCapacity(),
                        styles.metaText());

                Row dHead = door.createRow(5);
                dHead.setHeightInPoints(25f);
                String[] dCols = {"STT", "Số báo danh", "Mã HS", "Họ và tên thí sinh", "Lớp", "Vị trí ghế", "Chữ ký thí sinh"};
                for (int c = 0; c < dCols.length; c++) ExcelStyleKit.setText(dHead, c, dCols[c], styles.tableHeader());

                int dr = 6, cStt = 1;
                Map<String, ExamCandidateDto> byRowCol = new HashMap<>();
                for (ExamCandidateDto cand : cands) {
                    byRowCol.put(cand.seatRow() + ":" + cand.seatCol(), cand);
                    Row crow = door.createRow(dr++);
                    ExcelStyleKit.setInt(crow, 0, cStt++, styles.integerCell());
                    ExcelStyleKit.setText(crow, 1, cand.registrationNo(), styles.centerText());
                    ExcelStyleKit.setText(crow, 2, cand.studentCode(), styles.centerText());
                    ExcelStyleKit.setText(crow, 3, cand.fullName(), styles.leftText());
                    ExcelStyleKit.setText(crow, 4, cand.className(), styles.centerText());
                    ExcelStyleKit.setText(crow, 5, cand.seatCode() + " (" + cand.seatLabel() + ")", styles.centerText());
                    ExcelStyleKit.setText(crow, 6, "", styles.centerText());
                }

                int mapStart = dr + 1;
                ExcelStyleKit.setText(door.createRow(mapStart), 0,
                        "SƠ ĐỒ BÀN GHẾ PHÒNG THI (" + rm.seatCols() + " CỘT × " + rm.seatRows() + " HÀNG)", styles.metaText());
                Row mapHeader = door.createRow(mapStart + 1);
                mapHeader.setHeightInPoints(24f);
                ExcelStyleKit.setText(mapHeader, 0, "Hàng \\ Dãy", styles.tableHeader());
                for (int col = 1; col <= rm.seatCols(); col++) {
                    ExcelStyleKit.setText(mapHeader, col, "Dãy " + col, styles.tableHeader());
                }
                for (int rowNo = 1; rowNo <= rm.seatRows(); rowNo++) {
                    Row mRow = door.createRow(mapStart + 1 + rowNo);
                    mRow.setHeightInPoints(44f);
                    ExcelStyleKit.setText(mRow, 0, "Bàn " + rowNo, styles.centerText());
                    for (int colNo = 1; colNo <= rm.seatCols(); colNo++) {
                        ExamCandidateDto seatCand = byRowCol.get(rowNo + ":" + colNo);
                        String cellText = seatCand == null ? "Trống"
                                : seatCand.seatCode() + " — SBD " + seatCand.registrationNo()
                                + "\n" + seatCand.fullName() + " (" + seatCand.className() + ")";
                        ExcelStyleKit.setText(mRow, colNo, cellText, styles.wrapGrid());
                    }
                }
                int[] dWidths = {10, 24, 24, 28, 24, 16, 18};
                for (int i = 0; i < dWidths.length; i++) door.setColumnWidth(i, dWidths[i] * 256);
            }

            int[] widths = {6, 13, 14, 15, 7, 20, 22, 13, 8, 18, 25, 25};
            for (int i = 0; i < widths.length; i++) summary.setColumnWidth(i, widths[i] * 256);
            return ExcelStyleKit.toXlsxResponse(wb, "danh-sach-phong-thi-" + session.code());
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED",
                    "Không thể tạo tệp Excel danh sách phòng thi.");
        }
    }

    public ResponseEntity<byte[]> exportProctorsExcel(Long sessionId, UserPrincipal p) {
        assertManager(p);
        SessionRow session = loadSessionRow(sessionId);
        ExamInvigilationOverviewDto overview = buildInvigilationOverview(session);

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);

            Sheet scheduleSheet = wb.createSheet("Phan cong coi thi");
            scheduleSheet.getPrintSetup().setLandscape(true);
            ExcelStyleKit.setText(scheduleSheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
            ExcelStyleKit.setText(scheduleSheet.createRow(1), 0,
                    "BẢNG PHÂN CÔNG GIÁM THỊ COI THI — " + session.name().toUpperCase(Locale.ROOT), styles.titleHeader());
            ExcelStyleKit.setText(scheduleSheet.createRow(2), 0,
                    "Học kỳ: " + session.termName() + " (" + session.academicYearName() + ") | Tổng số phòng-ca: " + overview.roomCount(),
                    styles.metaText());

            Row h1 = scheduleSheet.createRow(4);
            h1.setHeightInPoints(26f);
            String[] cols1 = {"STT", "Ngày thi", "Thứ", "Ca thi", "Khung giờ", "Khối", "Môn thi", "Phòng thi", "Giám thị 1", "Giám thị 2"};
            for (int c = 0; c < cols1.length; c++) ExcelStyleKit.setText(h1, c, cols1[c], styles.tableHeader());

            int r1 = 5, stt1 = 1;
            for (ExamInvigilationDto a : overview.assignments()) {
                Row row = scheduleSheet.createRow(r1++);
                ExcelStyleKit.setInt(row, 0, stt1++, styles.integerCell());
                ExcelStyleKit.setText(row, 1, a.examDate().toString(), styles.centerText());
                ExcelStyleKit.setText(row, 2, a.dayLabel(), styles.centerText());
                ExcelStyleKit.setText(row, 3, a.shiftLabel(), styles.centerText());
                ExcelStyleKit.setText(row, 4, a.startTime() + " - " + a.endTime(), styles.centerText());
                ExcelStyleKit.setInt(row, 5, a.gradeLevel(), styles.integerCell());
                ExcelStyleKit.setText(row, 6, a.subjectName(), styles.leftText());
                ExcelStyleKit.setText(row, 7, a.roomLabel(), styles.leftText());
                ExcelStyleKit.setText(row, 8, a.proctor1Name() == null ? "Chưa phân công" : a.proctor1Name(), styles.leftText());
                ExcelStyleKit.setText(row, 9, a.proctor2Name() == null ? "Chưa phân công" : a.proctor2Name(), styles.leftText());
            }
            int[] w1 = {6, 13, 11, 14, 15, 7, 20, 24, 26, 26};
            for (int i = 0; i < w1.length; i++) scheduleSheet.setColumnWidth(i, w1[i] * 256);

            Sheet loadSheet = wb.createSheet("Thong ke so ca GV");
            ExcelStyleKit.setText(loadSheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
            ExcelStyleKit.setText(loadSheet.createRow(1), 0,
                    "THỐNG KÊ SỐ CA COI THI THEO GIÁO VIÊN — " + session.name().toUpperCase(Locale.ROOT), styles.titleHeader());
            Row h2 = loadSheet.createRow(3);
            h2.setHeightInPoints(26f);
            String[] cols2 = {"STT", "Mã cán bộ", "Họ và tên giáo viên", "Tổ chuyên môn", "Môn chính", "Ca tự động", "Ca chỉnh tay", "Tổng số ca"};
            for (int c = 0; c < cols2.length; c++) ExcelStyleKit.setText(h2, c, cols2[c], styles.tableHeader());

            int r2 = 4, stt2 = 1;
            for (TeacherInvigilationBalanceDto b : overview.teacherBalances()) {
                Row row = loadSheet.createRow(r2++);
                ExcelStyleKit.setInt(row, 0, stt2++, styles.integerCell());
                ExcelStyleKit.setText(row, 1, b.teacherCode() == null ? "" : b.teacherCode(), styles.centerText());
                ExcelStyleKit.setText(row, 2, b.teacherName(), styles.leftText());
                ExcelStyleKit.setText(row, 3, b.departmentName() == null ? "—" : b.departmentName(), styles.leftText());
                ExcelStyleKit.setText(row, 4, b.mainSubjectName() == null ? "—" : b.mainSubjectName(), styles.centerText());
                ExcelStyleKit.setInt(row, 5, b.dutyCount() - b.manualShifts(), styles.integerCell());
                ExcelStyleKit.setInt(row, 6, b.manualShifts(), styles.integerCell());
                ExcelStyleKit.setInt(row, 7, b.dutyCount(), styles.integerCell());
            }
            int[] w2 = {6, 15, 28, 24, 16, 15, 14, 14};
            for (int i = 0; i < w2.length; i++) loadSheet.setColumnWidth(i, w2[i] * 256);

            return ExcelStyleKit.toXlsxResponse(wb, "phan-cong-coi-thi-" + session.code());
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED",
                    "Không thể tạo tệp Excel phân công coi thi.");
        }
    }

    // =========================================================================
    // B.5. Tra cứu cá nhân: Lịch coi thi GV & Phiếu báo dự thi HS/PH
    // =========================================================================

    public MyInvigilationsDto getMyInvigilations(Long academicYearId, Long termId, Long examId, UserPrincipal p) {
        if (!isTeacher(p) && !isManager(p)) {
            throw forbidden("Chỉ tài khoản Giáo viên mới có lịch coi thi tập trung cá nhân.");
        }
        Long effTermId = termId;
        if (effTermId == null && examId == null && academicYearId == null) {
            effTermId = terms.findByIsCurrentTrue().map(Term::getId).orElse(null);
        }
        String teacherName = jdbc.queryForObject("SELECT full_name FROM users WHERE id = ?", String.class, p.getId());

        List<MyInvigilationDutyDto> duties = namedJdbc.query("""
                SELECT es.id AS session_id, es.name AS session_name, es.exam_type,
                       esch.id AS schedule_id, er.id AS exam_room_id, er.room_label,
                       rm.code AS room_code, rm.name AS room_name,
                       esch.grade, esch.subject_id, s.name AS subject_name,
                       esch.exam_date, esch.shift, esch.start_time, esch.end_time, esch.duration_min,
                       erp.proctor_slot,
                       (SELECT u2.full_name FROM exam_room_proctors p2
                        JOIN users u2 ON u2.id = p2.teacher_id
                        WHERE p2.exam_room_id = er.id AND p2.proctor_slot <> erp.proctor_slot
                        LIMIT 1) AS co_proctor_name,
                       (SELECT COUNT(*) FROM exam_candidates ec WHERE ec.exam_room_id = er.id) AS cand_cnt
                FROM exam_room_proctors erp
                JOIN exam_rooms er ON er.id = erp.exam_room_id
                JOIN exam_schedules esch ON esch.id = er.schedule_id
                JOIN exam_sessions es ON es.id = er.session_id
                JOIN subjects s ON s.id = esch.subject_id
                JOIN rooms rm ON rm.id = er.room_id
                WHERE erp.teacher_id = :teacherId
                  AND (CAST(:yearId AS BIGINT) IS NULL OR es.academic_year_id = :yearId)
                  AND (CAST(:termId AS BIGINT) IS NULL OR es.term_id = :termId)
                  AND (CAST(:examId AS BIGINT) IS NULL OR es.id = :examId)
                ORDER BY esch.exam_date ASC, esch.start_time ASC, er.room_order ASC
                """,
                new MapSqlParameterSource()
                        .addValue("teacherId", p.getId())
                        .addValue("yearId", academicYearId)
                        .addValue("termId", effTermId)
                        .addValue("examId", examId),
                (rs, i) -> {
                    long sId = rs.getLong(1);
                    String sName = rs.getString(2);
                    String eType = rs.getString(3);
                    long schId = rs.getLong(4);
                    long erId = rs.getLong(5);
                    LocalDate eDate = rs.getDate(12).toLocalDate();
                    String shift = rs.getString(13);
                    int dur = rs.getInt(16);
                    int slot = rs.getInt(17);
                    String roleCode = slot == 1 ? "PROCTOR_1" : "PROCTOR_2";
                    String roleLabel = slot == 1 ? "Giám thị 1" : "Giám thị 2";
                    return new MyInvigilationDutyDto(
                            erId, sId, sId, sName, sName, eType, examTypeLabel(eType),
                            schId, schId, eDate, dayLabel(eDate), shift, shiftLabel(shift),
                            TIME_FMT.format(rs.getTime(14).toLocalTime()),
                            TIME_FMT.format(rs.getTime(15).toLocalTime()),
                            dur, dur, erId, rs.getString(6), rs.getString(7), rs.getString(8),
                            rs.getInt(9), rs.getInt(9), rs.getString(10), rs.getString(11),
                            roleCode, roleLabel, slot, roleLabel, rs.getString(18), rs.getInt(19));
                });

        return new MyInvigilationsDto(p.getId(), teacherName, effTermId, duties.size(), duties);
    }

    public StudentExamCardDto getStudentExamCard(Long examId, Long termId, Long studentId, UserPrincipal p) {
        Long targetStudentId = resolveAuthorizedStudentId(studentId, p);
        Term effTerm = termId != null
                ? required(terms.findById(termId))
                : terms.findByIsCurrentTrue().orElse(null);
        Long effTermId = effTerm != null ? effTerm.getId() : null;
        Long effYearId = effTerm != null ? effTerm.getAcademicYear().getId() : null;

        Map<String, Object> stuInfo = namedJdbc.query("""
                SELECT s.student_code, u.full_name, s.date_of_birth, c.id AS class_id, c.name AS class_name, c.grade_level
                FROM students s
                JOIN users u ON u.id = s.id
                LEFT JOIN enrollments e ON e.student_id = s.id
                    AND (CAST(:yearId AS BIGINT) IS NULL OR e.academic_year_id = :yearId)
                LEFT JOIN classes c ON c.id = e.class_id
                WHERE s.id = :studentId
                ORDER BY e.id DESC NULLS LAST
                LIMIT 1
                """,
                new MapSqlParameterSource().addValue("yearId", effYearId).addValue("studentId", targetStudentId),
                rs -> {
                    if (!rs.next()) return null;
                    Map<String, Object> m = new HashMap<>();
                    m.put("code", rs.getString(1));
                    m.put("name", rs.getString(2));
                    m.put("dob", rs.getDate(3) == null ? null : rs.getDate(3).toLocalDate());
                    m.put("classId", rs.getObject(4, Long.class));
                    m.put("className", rs.getString(5));
                    m.put("grade", rs.getObject(6, Integer.class));
                    return m;
                });
        if (stuInfo == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "STUDENT_NOT_FOUND", "Không tìm thấy thông tin học sinh.");
        }

        // Resolve target exam session (explicit examId, or latest non-DRAFT session where student is registered)
        Long resolvedExamId = examId;
        if (resolvedExamId == null) {
            resolvedExamId = namedJdbc.query("""
                    SELECT es.id
                    FROM exam_registrations er
                    JOIN exam_sessions es ON es.id = er.session_id
                    WHERE er.student_id = :studentId
                      AND (CAST(:termId AS BIGINT) IS NULL OR es.term_id = :termId)
                      AND es.status <> 'DRAFT'
                    ORDER BY (es.status IN ('PUBLISHED', 'PLANNED', 'ARRANGED')) DESC, es.start_date DESC, es.id DESC
                    LIMIT 1
                    """, new MapSqlParameterSource()
                    .addValue("studentId", targetStudentId)
                    .addValue("termId", effTermId), rs -> rs.next() ? rs.getLong(1) : null);
        }

        SessionRow session = resolvedExamId != null ? loadSessionRow(resolvedExamId) : null;

        List<StudentExamScheduleItemDto> items = resolvedExamId == null ? List.of() : namedJdbc.query("""
                SELECT es.id AS session_id, es.name AS session_name, es.exam_type,
                       esch.id AS schedule_id, esch.subject_id, s.name AS subject_name, s.evaluation_mode,
                       esch.exam_date, esch.shift, esch.start_time, esch.end_time, esch.duration_min,
                       er.id AS exam_room_id, er.room_label, rm.code AS room_code, rm.name AS room_name,
                       ec.registration_no, ec.seat_no, ec.seat_row, ec.seat_col, ec.seat_label,
                       ec.attendance_status, ec.makeup_needed, ec.synced_to_gradebook,
                       ec.score_value, ec.comment_value,
                       (EXISTS (
                           SELECT 1 FROM gradebooks gb
                           WHERE gb.class_id = ec.class_id AND gb.term_id = es.term_id
                             AND gb.subject_id = esch.subject_id AND gb.status = 'PUBLISHED'
                       ) OR EXISTS (
                           SELECT 1 FROM assessments a
                           WHERE a.class_id = ec.class_id AND a.term_id = es.term_id
                             AND a.subject_id = esch.subject_id AND a.assessment_type = es.exam_type
                             AND a.ordinal = 1 AND a.is_published = TRUE
                       )) AS is_col_published
                FROM exam_candidates ec
                JOIN exam_rooms er ON er.id = ec.exam_room_id
                JOIN rooms rm ON rm.id = er.room_id
                JOIN exam_schedules esch ON esch.id = ec.schedule_id
                JOIN exam_sessions es ON es.id = ec.session_id
                JOIN subjects s ON s.id = esch.subject_id
                WHERE ec.student_id = :studentId AND ec.session_id = :sessionId
                ORDER BY esch.exam_date ASC, esch.start_time ASC
                """,
                new MapSqlParameterSource().addValue("studentId", targetStudentId).addValue("sessionId", resolvedExamId),
                (rs, i) -> {
                    String eType = rs.getString(3);
                    long schId = rs.getLong(4);
                    String evalMode = rs.getString(7);
                    LocalDate eDate = rs.getDate(8).toLocalDate();
                    String shift = rs.getString(9);
                    int dur = rs.getInt(12);
                    long erId = rs.getLong(13);
                    int seatNo = rs.getInt(18);
                    int seatRow = rs.getInt(19);
                    int seatCol = rs.getInt(20);
                    String att = rs.getString(22);
                    boolean synced = rs.getBoolean(24);
                    boolean colPub = rs.getBoolean(27);
                    boolean showScore = synced && colPub;
                    BigDecimal shownScore = showScore ? rs.getBigDecimal(25) : null;
                    String shownComment = showScore ? rs.getString(26) : null;
                    return new StudentExamScheduleItemDto(
                            rs.getLong(1), rs.getString(2), eType, examTypeLabel(eType),
                            schId, schId, rs.getString(5), rs.getString(6),
                            evalMode, evaluationModeLabel(evalMode),
                            eDate, dayLabel(eDate), shift, shiftLabel(shift),
                            TIME_FMT.format(rs.getTime(10).toLocalTime()),
                            TIME_FMT.format(rs.getTime(11).toLocalTime()),
                            dur, dur, erId, erId, rs.getString(14), rs.getString(15), rs.getString(16),
                            rs.getString(17), seatNo, toSeatCode(seatRow, seatCol), rs.getString(21),
                            seatRow, seatCol, att, attendanceStatusLabel(att),
                            rs.getBoolean(23), showScore, shownScore, shownComment, commentLabel(shownComment));
                });

        String sbd = !items.isEmpty() ? items.getFirst().registrationNo()
                : (resolvedExamId == null ? "" : jdbc.query(
                "SELECT registration_no FROM exam_registrations WHERE session_id = ? AND student_id = ?",
                rs -> rs.next() ? rs.getString(1) : "", resolvedExamId, targetStudentId));

        StudentExamScheduleItemDto first = items.isEmpty() ? null : items.getFirst();
        return new StudentExamCardDto(
                session == null ? 0L : session.id(),
                session == null ? "" : session.code(),
                session == null ? "Chưa có kỳ thi tập trung" : session.name(),
                session == null ? "MIDTERM" : session.examType(),
                session == null ? "" : examTypeLabel(session.examType()),
                session == null ? "PLANNED" : session.status(),
                session == null ? "" : statusLabel(session.status()),
                session != null ? session.academicYearName()
                        : (effTerm != null ? effTerm.getAcademicYear().getName() : ""),
                session != null ? session.termId() : effTermId,
                session != null ? session.termName() : (effTerm != null ? effTerm.getName() : ""),
                targetStudentId,
                (String) stuInfo.get("code"),
                (String) stuInfo.get("name"),
                (String) stuInfo.get("name"),
                (LocalDate) stuInfo.get("dob"),
                (Long) stuInfo.get("classId"),
                (String) stuInfo.get("className"),
                (Integer) stuInfo.get("grade"),
                (Integer) stuInfo.get("grade"),
                sbd, sbd,
                first == null ? null : first.roomCode(),
                first == null ? null : first.roomName(),
                first == null ? null : first.seatNo(),
                first == null ? null : first.seatCode(),
                first == null ? null : first.seatRow(),
                first == null ? null : first.seatCol(),
                session == null ? MAX_ROOM_STUDENTS : session.maxStudentsPerRoom(),
                items, items);
    }

    private Long resolveAuthorizedStudentId(Long studentId, UserPrincipal p) {
        if (isManager(p)) {
            if (studentId == null) throw invalid("Vui lòng truyền studentId cần tra cứu.");
            return studentId;
        }
        boolean isStu = access.role(p, "student");
        boolean isGuard = access.role(p, "guardian");
        if (isStu && !isGuard) {
            if (studentId != null && !studentId.equals(p.getId())) {
                throw forbidden("Học sinh chỉ được xem lịch thi và số báo danh của chính mình.");
            }
            return p.getId();
        }
        if (isGuard) {
            Set<Long> verified = new LinkedHashSet<>(access.personalStudents(p));
            verified.remove(p.getId());
            if (verified.isEmpty()) {
                throw forbidden("Tài khoản phụ huynh chưa có liên kết học sinh ở trạng thái Đã xác minh.");
            }
            if (studentId != null) {
                if (!verified.contains(studentId)) {
                    throw forbidden("Bạn chỉ được xem lịch thi của học sinh đã xác minh liên kết phụ huynh.");
                }
                return studentId;
            }
            return verified.stream().sorted().findFirst().orElseThrow();
        }
        if (studentId != null) {
            access.readStudent(p, studentId, null);
            return studentId;
        }
        throw forbidden("Chỉ Học sinh hoặc Phụ huynh có liên kết xác minh được tra cứu phiếu dự thi tại đây.");
    }

    // =========================================================================
    // Proctor Constraint Engine (Condition 2: All-grade + Distinct Co-Proctor Subject)
    // =========================================================================

    private Map<Long, Set<String>> computeOverlappingSubjectsByRoom(List<RoomSlotContext> rooms) {
        Map<Long, Set<String>> result = new HashMap<>();
        for (RoomSlotContext a : rooms) {
            Set<String> subjs = new HashSet<>();
            subjs.add(a.subjectId());
            for (RoomSlotContext b : rooms) {
                if (a.examDate().equals(b.examDate())
                        && (a.shift().equals(b.shift())
                        || (a.startTime().isBefore(b.endTime()) && b.startTime().isBefore(a.endTime())))) {
                    subjs.add(b.subjectId());
                }
            }
            result.put(a.examRoomId(), subjs);
        }
        return result;
    }

    private ProctorConstraintState loadProctorConstraintState(Long academicYearId, Long termId, Long excludeSessionId) {
        ProctorConstraintState state = new ProctorConstraintState();

        // Condition 2: All subjects taught by each teacher across ALL grades (main_subject_id + teaching_assignments + PUBLISHED TKB)
        jdbc.query("""
                SELECT sp.user_id, sp.main_subject_id
                FROM staff_profiles sp
                WHERE sp.main_subject_id IS NOT NULL
                UNION
                SELECT a.teacher_id, a.subject_id
                FROM teaching_assignments a
                JOIN classes c ON c.id = a.class_id
                WHERE c.academic_year_id = ? AND a.subject_id <> 'CHUYEN_DE'
                UNION
                SELECT te.teacher_id, te.subject_id
                FROM timetable_entries te
                JOIN timetable_versions tv ON tv.id = te.version_id
                WHERE tv.term_id = ? AND tv.status = 'PUBLISHED' AND te.teacher_id IS NOT NULL
                  AND te.kind = 'LESSON' AND te.subject_id <> 'CHUYEN_DE'
                """, rs -> {
            state.teacherAllSubjects.computeIfAbsent(rs.getLong(1), k -> new HashSet<>())
                    .add(rs.getString(2));
        }, academicYearId, termId);

        // PUBLISHED TKB windows
        jdbc.query("""
                SELECT te.teacher_id, te.day_of_week, te.session, te.period_no, tp.start_time, tp.end_time
                FROM timetable_entries te
                JOIN timetable_versions tv ON tv.id = te.version_id
                JOIN timetable_periods tp ON tp.session = te.session AND tp.period_no = te.period_no
                WHERE tv.term_id = ? AND tv.status = 'PUBLISHED' AND te.teacher_id IS NOT NULL
                """, rs -> {
                    state.publishedTkbByTeacher.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                            .add(new TimetableSlotWindow(
                                    rs.getInt(2), rs.getString(3), rs.getInt(4),
                                    rs.getTime(5).toLocalTime(), rs.getTime(6).toLocalTime()));
                }, termId);

        // Teacher unavailability windows
        jdbc.query("""
                SELECT tu.teacher_id, tu.day_of_week, tu.session, tu.period_no, tp.start_time, tp.end_time
                FROM teacher_unavailability tu
                JOIN timetable_periods tp ON tp.session = tu.session AND tp.period_no = tu.period_no
                WHERE tu.term_id = ?
                """, rs -> {
                    state.unavailabilityByTeacher.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                            .add(new TimetableSlotWindow(
                                    rs.getInt(2), rs.getString(3), rs.getInt(4),
                                    rs.getTime(5).toLocalTime(), rs.getTime(6).toLocalTime()));
                }, termId);

        // Materialized lesson_logs on actual dates
        jdbc.query("""
                SELECT COALESCE(l.actual_teacher_id, l.scheduled_teacher_id) AS eff_teacher,
                       l.lesson_date, tp.start_time, tp.end_time, l.period_no, l.session
                FROM lesson_logs l
                JOIN timetable_periods tp ON tp.session = l.session AND tp.period_no = l.period_no
                WHERE l.term_id = ? AND COALESCE(l.actual_teacher_id, l.scheduled_teacher_id) IS NOT NULL
                """, rs -> {
                    state.lessonLogsByTeacher.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                            .add(new LessonLogBusySlot(
                                    rs.getDate(2).toLocalDate(),
                                    rs.getTime(3).toLocalTime(), rs.getTime(4).toLocalTime(),
                                    rs.getInt(5), rs.getString(6)));
                }, termId);

        // Existing proctoring assignments
        namedJdbc.query("""
                SELECT erp.teacher_id, er.id, esch.exam_date, esch.shift, esch.start_time, esch.end_time
                FROM exam_room_proctors erp
                JOIN exam_rooms er ON er.id = erp.exam_room_id
                JOIN exam_schedules esch ON esch.id = er.schedule_id
                WHERE (CAST(:excludeSessionId AS BIGINT) IS NULL OR er.session_id <> :excludeSessionId)
                """, new MapSqlParameterSource("excludeSessionId", excludeSessionId),
                rs -> {
                    state.busyExamWindows.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                            .add(new ExamBusyWindow(
                                    rs.getLong(2), rs.getDate(3).toLocalDate(), rs.getString(4),
                                    rs.getTime(5).toLocalTime(), rs.getTime(6).toLocalTime()));
                });

        return state;
    }

    private static boolean teachersShareSubject(Long t1, Long t2, ProctorConstraintState state) {
        Set<String> s1 = state.teacherAllSubjects.getOrDefault(t1, Set.of());
        Set<String> s2 = state.teacherAllSubjects.getOrDefault(t2, Set.of());
        for (String sub : s1) {
            if (s2.contains(sub)) return true;
        }
        return false;
    }

    private static String validateProctorHardConstraints(
            TeacherPoolRow teacher, RoomSlotContext room, Set<String> shiftBlockedSubjects,
            ProctorConstraintState state, Long ignoreExamRoomId) {
        // Hard Rule 1 (Condition 2): Must not proctor a subject the teacher teaches (ALL grades, entire shift!)
        Set<String> taught = state.teacherAllSubjects.getOrDefault(teacher.id(), Set.of());
        for (String sub : shiftBlockedSubjects) {
            if (taught.contains(sub)) {
                return "Giáo viên " + teacher.fullName() + " giảng dạy môn thi (" + sub
                        + ") trong ca này nên không được phân công coi thi (áp dụng cho mọi khối).";
            }
        }

        // Hard Rule 2: Must not overlap PUBLISHED timetable, teacher unavailability, or lesson_logs on examDate
        int dow = room.examDate().getDayOfWeek().getValue();
        if (dow <= 6) {
            for (TimetableSlotWindow tkb : state.publishedTkbByTeacher.getOrDefault(teacher.id(), List.of())) {
                if (tkb.dayOfWeek() == dow && tkb.start().isBefore(room.endTime()) && room.startTime().isBefore(tkb.end())) {
                    return "Giáo viên " + teacher.fullName() + " bị trùng tiết dạy trong Thời khóa biểu công bố ("
                            + ("AFTERNOON".equals(tkb.session()) ? "Chiều" : "Sáng")
                            + " Tiết " + tkb.periodNo() + " ngày " + room.examDate() + ").";
                }
            }
            for (TimetableSlotWindow unav : state.unavailabilityByTeacher.getOrDefault(teacher.id(), List.of())) {
                if (unav.dayOfWeek() == dow && unav.start().isBefore(room.endTime()) && room.startTime().isBefore(unav.end())) {
                    return "Giáo viên " + teacher.fullName() + " có lịch bận đăng ký vào khung giờ thi ngày " + room.examDate() + ".";
                }
            }
            for (LessonLogBusySlot ll : state.lessonLogsByTeacher.getOrDefault(teacher.id(), List.of())) {
                if (ll.date().equals(room.examDate()) && ll.start().isBefore(room.endTime()) && room.startTime().isBefore(ll.end())) {
                    return "Giáo viên " + teacher.fullName() + " bị trùng tiết dạy thực tế ngày " + room.examDate() + ".";
                }
            }
        }

        // Hard Rule 3: Must not overlap another exam room proctoring duty
        for (ExamBusyWindow bw : state.busyExamWindows.getOrDefault(teacher.id(), List.of())) {
            if (Objects.equals(bw.examRoomId(), ignoreExamRoomId)) continue;
            if (bw.date().equals(room.examDate())
                    && (bw.shift().equals(room.shift())
                    || (bw.start().isBefore(room.endTime()) && room.startTime().isBefore(bw.end())))) {
                return "Giáo viên " + teacher.fullName()
                        + " đã được phân công coi thi tại phòng khác trong cùng ca/khung giờ ngày " + room.examDate() + ".";
            }
        }
        return null;
    }

    // =========================================================================
    // Internal Query & Builder Helpers
    // =========================================================================

    private ExamInvigilationOverviewDto buildInvigilationOverview(SessionRow session) {
        List<RoomSlotContext> rooms = loadRoomContexts(session.id(), null, null);
        List<Long> roomIds = rooms.stream().map(RoomSlotContext::examRoomId).toList();
        Map<Long, List<ExamProctorDto>> proctorsByRoom = roomIds.isEmpty() ? Map.of() : loadProctorsByRoomIds(roomIds);

        List<ExamInvigilationDto> assignments = new ArrayList<>(rooms.size());
        int assignedSlotCount = 0;
        for (RoomSlotContext rm : rooms) {
            List<ExamProctorDto> prs = proctorsByRoom.getOrDefault(rm.examRoomId(), List.of());
            ExamProctorDto p1 = prs.stream().filter(x -> x.proctorSlot() == 1).findFirst().orElse(null);
            ExamProctorDto p2 = prs.stream().filter(x -> x.proctorSlot() == 2).findFirst().orElse(null);
            if (p1 != null) assignedSlotCount++;
            if (p2 != null) assignedSlotCount++;
            assignments.add(new ExamInvigilationDto(
                    rm.examRoomId(), rm.scheduleId(), rm.examRoomId(),
                    rm.roomCode(), rm.roomName(), rm.roomLabel(),
                    rm.examDate(), dayLabel(rm.examDate()),
                    rm.shift(), shiftLabel(rm.shift()),
                    TIME_FMT.format(rm.startTime()), TIME_FMT.format(rm.endTime()),
                    rm.subjectId(), rm.subjectName(),
                    rm.grade(), rm.grade(),
                    p1 == null ? null : p1.teacherId(), p1 == null ? null : p1.teacherName(),
                    p2 == null ? null : p2.teacherId(), p2 == null ? null : p2.teacherName(),
                    null, rm.version()));
        }

        List<TeacherPoolRow> pool = loadEligibleTeacherPool(session.academicYearId());
        Map<Long, int[]> counts = new HashMap<>();
        jdbc.query("""
                SELECT erp.teacher_id,
                       COUNT(*) AS total_cnt,
                       COUNT(*) FILTER (WHERE erp.is_manual = TRUE) AS manual_cnt
                FROM exam_room_proctors erp
                JOIN exam_rooms er ON er.id = erp.exam_room_id
                WHERE er.session_id = ?
                GROUP BY erp.teacher_id
                """, rs -> { counts.put(rs.getLong(1), new int[]{rs.getInt(2), rs.getInt(3)}); }, session.id());

        List<TeacherInvigilationBalanceDto> balances = new ArrayList<>(pool.size());
        int minLoad = pool.isEmpty() ? 0 : Integer.MAX_VALUE;
        int maxLoad = 0;
        for (TeacherPoolRow t : pool) {
            int[] c = counts.getOrDefault(t.id(), new int[]{0, 0});
            if (c[0] < minLoad) minLoad = c[0];
            if (c[0] > maxLoad) maxLoad = c[0];
            balances.add(new TeacherInvigilationBalanceDto(
                    t.id(), t.code(), t.fullName(), t.departmentName(),
                    t.mainSubjectId(), t.mainSubjectName(), t.mainSubjectName(),
                    c[0], c[0], c[1]));
        }
        if (minLoad == Integer.MAX_VALUE) minLoad = 0;
        balances.sort(Comparator.comparingInt(TeacherInvigilationBalanceDto::dutyCount).reversed()
                .thenComparing(TeacherInvigilationBalanceDto::teacherName));

        return new ExamInvigilationOverviewDto(
                session.id(), rooms.size(), assignedSlotCount, minLoad, maxLoad,
                assignments, balances, balances);
    }

    private List<ExamRoomDto> buildExamRoomDtos(List<RoomSlotContext> rooms) {
        if (rooms.isEmpty()) return List.of();
        List<Long> roomIds = rooms.stream().map(RoomSlotContext::examRoomId).toList();
        Map<Long, List<ExamProctorDto>> proctorsByRoom = loadProctorsByRoomIds(roomIds);

        Map<Long, List<ExamCandidateSeatDto>> candsByRoom = new HashMap<>();
        Map<Long, int[]> scoreStatsByRoom = new HashMap<>();
        namedJdbc.query("""
                SELECT ec.exam_room_id, ec.id, ec.student_id, st.student_code, u.full_name, st.date_of_birth,
                       ec.class_id, c.name AS class_name, c.grade_level, ec.registration_no,
                       ec.seat_no, ec.seat_row, ec.seat_col, ec.seat_label, ec.attendance_status,
                       rm.code AS room_code, rm.name AS room_name,
                       (ec.score_value IS NOT NULL OR ec.comment_value IS NOT NULL OR ec.attendance_status <> 'PRESENT') AS is_scored,
                       ec.synced_to_gradebook
                FROM exam_candidates ec
                JOIN students st ON st.id = ec.student_id
                JOIN users u ON u.id = st.id
                JOIN classes c ON c.id = ec.class_id
                JOIN exam_rooms er ON er.id = ec.exam_room_id
                JOIN rooms rm ON rm.id = er.room_id
                WHERE ec.exam_room_id IN (:roomIds)
                ORDER BY ec.exam_room_id ASC, ec.seat_no ASC
                """, new MapSqlParameterSource("roomIds", roomIds), rs -> {
            long erId = rs.getLong(1);
            int seatNo = rs.getInt(11);
            int seatRow = rs.getInt(12);
            int seatCol = rs.getInt(13);
            String att = rs.getString(15);
            String sbd = rs.getString(10);
            String fullName = rs.getString(5);
            candsByRoom.computeIfAbsent(erId, k -> new ArrayList<>()).add(new ExamCandidateSeatDto(
                    rs.getLong(2), rs.getLong(3), rs.getString(4), fullName, fullName,
                    rs.getDate(6) == null ? null : rs.getDate(6).toLocalDate(),
                    rs.getLong(7), rs.getString(8), rs.getInt(9),
                    sbd, sbd, erId, rs.getString(16), rs.getString(17),
                    seatNo, toSeatCode(seatRow, seatCol), rs.getString(14),
                    seatRow, seatCol, att, attendanceStatusLabel(att)));
            int[] st = scoreStatsByRoom.computeIfAbsent(erId, k -> new int[2]);
            if (rs.getBoolean(18)) st[0]++;
            if (rs.getBoolean(19)) st[1]++;
        });

        List<ExamRoomDto> out = new ArrayList<>(rooms.size());
        for (RoomSlotContext rm : rooms) {
            List<ExamCandidateSeatDto> cands = candsByRoom.getOrDefault(rm.examRoomId(), List.of());
            int[] st = scoreStatsByRoom.getOrDefault(rm.examRoomId(), new int[2]);
            List<ExamRoomClassCountDto> breakdown = buildClassBreakdown(
                    cands.stream().map(ExamCandidateSeatDto::className).toList());
            out.add(new ExamRoomDto(
                    rm.examRoomId(), rm.examRoomId(), rm.examRoomId(), rm.roomId(),
                    rm.sessionId(), rm.scheduleId(), rm.scheduleId(),
                    rm.grade(), rm.grade(), rm.subjectId(), rm.subjectName(),
                    rm.evaluationMode(), evaluationModeLabel(rm.evaluationMode()),
                    rm.examDate(), dayLabel(rm.examDate()),
                    rm.shift(), shiftLabel(rm.shift()),
                    TIME_FMT.format(rm.startTime()), TIME_FMT.format(rm.endTime()),
                    rm.durationMin(), rm.durationMin(),
                    rm.roomCode(), rm.roomName(), rm.roomOrder(), rm.roomLabel(),
                    rm.maxCapacity(), rm.maxCapacity(), rm.seatRows(), rm.seatCols(),
                    cands.size(), cands.size(), st[0], st[1],
                    breakdown, proctorsByRoom.getOrDefault(rm.examRoomId(), List.of()), cands, rm.version()));
        }
        return out;
    }

    private static List<ExamRoomClassCountDto> buildClassBreakdown(List<String> classNames) {
        Map<String, Integer> counts = new TreeMap<>();
        for (String cn : classNames) {
            if (cn != null && !cn.isBlank()) counts.merge(cn, 1, Integer::sum);
        }
        return counts.entrySet().stream()
                .map(e -> new ExamRoomClassCountDto(e.getKey(), e.getValue()))
                .toList();
    }

    private List<ExamScoreEntryRowDto> loadScoreSheetRows(
            Long sessionId, Long slotId, Long examRoomId, Long classId, String subjectId) {
        return namedJdbc.query("""
                SELECT ec.id, ec.student_id, ec.registration_no, st.student_code, u.full_name,
                       ec.class_id, c.name AS class_name, er.room_label,
                       ec.score_value, ec.comment_value, ec.attendance_status, ec.absence_reason,
                       ec.synced_to_gradebook, ec.makeup_needed, ec.version
                FROM exam_candidates ec
                JOIN students st ON st.id = ec.student_id
                JOIN users u ON u.id = st.id
                JOIN classes c ON c.id = ec.class_id
                JOIN exam_rooms er ON er.id = ec.exam_room_id
                JOIN exam_schedules esch ON esch.id = ec.schedule_id
                WHERE ec.session_id = :sessionId
                  AND (CAST(:slotId AS BIGINT) IS NULL OR ec.schedule_id = :slotId)
                  AND (CAST(:examRoomId AS BIGINT) IS NULL OR ec.exam_room_id = :examRoomId)
                  AND (CAST(:classId AS BIGINT) IS NULL OR ec.class_id = :classId)
                  AND (CAST(:subjectId AS VARCHAR) IS NULL OR esch.subject_id = :subjectId)
                ORDER BY ec.registration_no ASC, ec.seat_no ASC
                """, new MapSqlParameterSource()
                .addValue("sessionId", sessionId)
                .addValue("slotId", slotId)
                .addValue("examRoomId", examRoomId)
                .addValue("classId", classId)
                .addValue("subjectId", subjectId),
                (rs, i) -> {
                    String att = rs.getString(11);
                    String absType = toScoreAbsenceType(att);
                    String comment = rs.getString(10);
                    String fullName = rs.getString(5);
                    return new ExamScoreEntryRowDto(
                            rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4),
                            fullName, fullName, rs.getLong(6), rs.getString(7), rs.getString(8),
                            "NONE".equals(absType) ? rs.getBigDecimal(9) : null,
                            "NONE".equals(absType) ? comment : null,
                            "NONE".equals(absType) ? commentLabel(comment) : null,
                            absType, absenceTypeLabel(absType), rs.getString(12),
                            rs.getBoolean(13), rs.getBoolean(14) || "EXCUSED".equals(absType),
                            rs.getLong(15));
                });
    }

    private Assessment ensureGradebookAndPeriodicAssessment(
            ClassEntity schoolClass, Term term, Subject subject, String targetAssessmentType) {
        Long classId = schoolClass.getId();
        Long termId = term.getId();
        String subjectId = subject.getId();

        jdbc.update("""
                INSERT INTO gradebooks (class_id, term_id, subject_id, status, version)
                VALUES (?, ?, ?, 'OPEN', 0)
                ON CONFLICT (class_id, term_id, subject_id) DO NOTHING
                """, classId, termId, subjectId);

        List<Assessment> existing = assessments.findBySchoolClassIdAndTermIdAndSubjectIdOrderByAssessmentTypeAscOrdinalAscIdAsc(
                classId, termId, subjectId);
        Set<String> present = existing.stream()
                .map(a -> a.getAssessmentType() + ":" + a.getOrdinal())
                .collect(Collectors.toSet());

        Tt22Calculator.Mode mode = "COMMENT".equals(subject.getEvaluationMode())
                ? Tt22Calculator.Mode.COMMENT : Tt22Calculator.Mode.SCORE;
        int ppy = subject.getPeriodsPerYear() != null && subject.getPeriodsPerYear() > 0
                ? subject.getPeriodsPerYear() : Math.max(35, subject.getWeeklyPeriods() * 35);
        int baseTx = Tt22Calculator.regularCount(mode, ppy);

        boolean created = false;
        for (int i = 1; i <= baseTx; i++) {
            if (!present.contains("TX:" + i)) {
                assessments.save(Assessment.builder()
                        .schoolClass(schoolClass).term(term).subject(subject)
                        .title("TX" + i).assessmentType("TX").ordinal((short) i).build());
                created = true;
            }
        }
        if (!present.contains("MIDTERM:1")) {
            assessments.save(Assessment.builder()
                    .schoolClass(schoolClass).term(term).subject(subject)
                    .title("Giữa kỳ").assessmentType("MIDTERM").ordinal((short) 1).build());
            created = true;
        }
        if (!present.contains("FINAL:1")) {
            assessments.save(Assessment.builder()
                    .schoolClass(schoolClass).term(term).subject(subject)
                    .title("Cuối kỳ").assessmentType("FINAL").ordinal((short) 1).build());
            created = true;
        }
        if (created) {
            assessments.flush();
            existing = assessments.findBySchoolClassIdAndTermIdAndSubjectIdOrderByAssessmentTypeAscOrdinalAscIdAsc(
                    classId, termId, subjectId);
        }

        return existing.stream()
                .filter(a -> targetAssessmentType.equals(a.getAssessmentType()) && a.getOrdinal() == 1)
                .findFirst()
                .orElseThrow(() -> new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "ASSESSMENT_INIT_FAILED",
                        "Không thể khởi tạo cột điểm định kỳ cho sổ điểm."));
    }

    private List<StudentSortEntry> loadStudentsForSessionYear(Long academicYearId) {
        return jdbc.query("""
                SELECT s.id, s.student_code, u.full_name, s.date_of_birth,
                       c.id AS class_id, c.name AS class_name, c.grade_level,
                       c.combination_id AS class_comb_id,
                       ssc.combination_id AS stu_comb_id
                FROM enrollments e
                JOIN students s ON s.id = e.student_id
                JOIN users u ON u.id = s.id
                JOIN classes c ON c.id = e.class_id
                LEFT JOIN student_subject_choices ssc
                    ON ssc.student_id = s.id AND ssc.academic_year_id = e.academic_year_id
                WHERE e.academic_year_id = ? AND e.status = 'STUDYING'
                """, (rs, i) -> {
            String fullName = rs.getString(3) == null ? "" : rs.getString(3).trim();
            String[] parts = fullName.isEmpty() ? new String[]{""} : fullName.split("\\s+");
            String first = parts[parts.length - 1];
            String last = parts.length > 1 ? parts[0] : "";
            String middle = parts.length > 2
                    ? String.join(" ", Arrays.copyOfRange(parts, 1, parts.length - 1)) : "";
            return new StudentSortEntry(
                    rs.getLong(1), rs.getString(2), fullName,
                    rs.getDate(4) == null ? null : rs.getDate(4).toLocalDate(),
                    first, middle, last,
                    rs.getLong(5), rs.getString(6), rs.getInt(7),
                    rs.getObject(8, Long.class), rs.getObject(9, Long.class));
        }, academicYearId);
    }

    private Map<Long, Set<String>> loadCombinationSubjectMap(Long academicYearId) {
        Map<Long, Set<String>> map = new HashMap<>();
        jdbc.query("""
                SELECT sci.combination_id, sci.subject_id
                FROM subject_combination_items sci
                JOIN subject_combinations sc ON sc.id = sci.combination_id
                WHERE sc.academic_year_id = ?
                """, rs -> { map.computeIfAbsent(rs.getLong(1), k -> new HashSet<>()).add(rs.getString(2)); }, academicYearId);
        return map;
    }

    private Set<String> loadClassSubjectSet(Long academicYearId, Long termId) {
        Set<String> set = new HashSet<>();
        jdbc.query("""
                SELECT a.class_id, a.subject_id
                FROM teaching_assignments a
                JOIN classes c ON c.id = a.class_id
                WHERE c.academic_year_id = ? AND (a.term_id = ? OR a.term_id IS NULL)
                UNION
                SELECT gb.class_id, gb.subject_id FROM gradebooks gb WHERE gb.term_id = ?
                """, rs -> { set.add(rs.getLong(1) + ":" + rs.getString(2)); }, academicYearId, termId, termId);
        return set;
    }

    private static boolean isStudentStudyingSubject(
            StudentSortEntry st, String subjectId, boolean compulsory,
            Map<Long, Set<String>> comboSubjects, Set<String> classSubjects) {
        if (compulsory) return true;
        if (classSubjects.contains(st.classId() + ":" + subjectId)) return true;
        Long combId = st.studentCombinationId() != null ? st.studentCombinationId() : st.classCombinationId();
        return combId != null && comboSubjects.getOrDefault(combId, Set.of()).contains(subjectId);
    }

    private List<TeacherPoolRow> loadEligibleTeacherPool(Long academicYearId) {
        return jdbc.query("""
                SELECT DISTINCT u.id, COALESCE(sp.staff_code, u.code) AS code, u.full_name,
                       sp.department_id, d.name AS dept_name,
                       sp.main_subject_id, s.name AS main_subject_name
                FROM users u
                LEFT JOIN staff_profiles sp ON sp.user_id = u.id
                LEFT JOIN departments d ON d.id = sp.department_id
                LEFT JOIN subjects s ON s.id = sp.main_subject_id
                WHERE u.status = 'ACTIVE'
                  AND (
                      (sp.main_subject_id IS NOT NULL AND sp.position IN ('GIAO_VIEN', 'TO_TRUONG', 'TO_PHO'))
                      OR EXISTS (
                          SELECT 1 FROM teaching_assignments ta
                          JOIN classes c ON c.id = ta.class_id
                          WHERE ta.teacher_id = u.id AND c.academic_year_id = ?
                      )
                  )
                ORDER BY u.id ASC
                """, (rs, i) -> new TeacherPoolRow(
                rs.getLong(1), rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7)), academicYearId);
    }

    private List<ExamCandidateDto> loadRoomCandidates(
            Long examRoomId, String subjectId, Long termId, int grade, UserPrincipal p) {
        boolean manager = isManager(p);
        return jdbc.query("""
                SELECT ec.id, ec.student_id, st.student_code, u.full_name, st.date_of_birth,
                       ec.class_id, c.name AS class_name, ec.registration_no,
                       ec.seat_no, ec.seat_row, ec.seat_col, ec.seat_label,
                       ec.attendance_status, ec.absence_reason,
                       ec.score_value, ec.comment_value, ec.makeup_needed,
                       ec.synced_to_gradebook, ec.synced_at, ec.version
                FROM exam_candidates ec
                JOIN students st ON st.id = ec.student_id
                JOIN users u ON u.id = st.id
                JOIN classes c ON c.id = ec.class_id
                WHERE ec.exam_room_id = ?
                ORDER BY ec.seat_no ASC
                """, (rs, i) -> {
            long cId = rs.getLong(6);
            boolean canEdit = manager || access.teaches(p, cId, subjectId, termId);
            String fullName = rs.getString(4);
            String sbd = rs.getString(8);
            int seatRow = rs.getInt(10);
            int seatCol = rs.getInt(11);
            String att = rs.getString(13);
            String comment = rs.getString(16);
            return new ExamCandidateDto(
                    rs.getLong(1), rs.getLong(2), rs.getString(3), fullName, fullName,
                    rs.getDate(5) == null ? null : rs.getDate(5).toLocalDate(),
                    cId, rs.getString(7), grade, sbd, sbd,
                    rs.getInt(9), seatRow, seatCol, toSeatCode(seatRow, seatCol), rs.getString(12),
                    att, attendanceStatusLabel(att), rs.getString(14),
                    rs.getBigDecimal(15), comment, commentLabel(comment),
                    rs.getBoolean(17), rs.getBoolean(18),
                    toOffset(toInstant(rs.getTimestamp(19))), canEdit, rs.getLong(20));
        }, examRoomId);
    }

    private Map<Long, List<ExamProctorDto>> loadProctorsByRoomIds(List<Long> roomIds) {
        if (roomIds.isEmpty()) return Map.of();
        Map<Long, List<ExamProctorDto>> map = new HashMap<>();
        namedJdbc.query("""
                SELECT erp.exam_room_id, erp.proctor_slot, erp.teacher_id,
                       COALESCE(sp.staff_code, u.code) AS t_code, u.full_name,
                       erp.is_manual, erp.notes
                FROM exam_room_proctors erp
                JOIN users u ON u.id = erp.teacher_id
                LEFT JOIN staff_profiles sp ON sp.user_id = u.id
                WHERE erp.exam_room_id IN (:ids)
                ORDER BY erp.exam_room_id ASC, erp.proctor_slot ASC
                """, new MapSqlParameterSource("ids", roomIds), rs -> {
            int slot = rs.getInt(2);
            map.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                    .add(new ExamProctorDto(slot, slot == 1 ? "Giám thị 1" : "Giám thị 2",
                            rs.getLong(3), rs.getString(4), rs.getString(5),
                            rs.getBoolean(6), rs.getString(7)));
        });
        return map;
    }

    private List<RoomSlotContext> loadRoomContexts(Long sessionId, Long scheduleId, Integer grade) {
        return namedJdbc.query("""
                SELECT er.id, er.session_id, es.academic_year_id, es.term_id, er.schedule_id,
                       esch.grade, esch.subject_id, s.name, s.evaluation_mode,
                       esch.exam_date, esch.shift, esch.start_time, esch.end_time, esch.duration_min,
                       er.room_id, rm.code, rm.name, er.room_order, er.room_label,
                       er.max_capacity, er.seat_rows, er.seat_cols, er.version
                FROM exam_rooms er
                JOIN exam_sessions es ON es.id = er.session_id
                JOIN exam_schedules esch ON esch.id = er.schedule_id
                JOIN subjects s ON s.id = esch.subject_id
                JOIN rooms rm ON rm.id = er.room_id
                WHERE er.session_id = :sessionId
                  AND (CAST(:scheduleId AS BIGINT) IS NULL OR er.schedule_id = :scheduleId)
                  AND (CAST(:grade AS SMALLINT) IS NULL OR esch.grade = :grade)
                ORDER BY esch.exam_date ASC, esch.start_time ASC, esch.grade ASC, er.room_order ASC
                """, new MapSqlParameterSource()
                .addValue("sessionId", sessionId)
                .addValue("scheduleId", scheduleId)
                .addValue("grade", grade),
                (rs, i) -> mapRoomContext(rs));
    }

    private RoomSlotContext loadRoomContextOrThrow(Long sessionId, Long examRoomId) {
        List<RoomSlotContext> list = jdbc.query("""
                SELECT er.id, er.session_id, es.academic_year_id, es.term_id, er.schedule_id,
                       esch.grade, esch.subject_id, s.name, s.evaluation_mode,
                       esch.exam_date, esch.shift, esch.start_time, esch.end_time, esch.duration_min,
                       er.room_id, rm.code, rm.name, er.room_order, er.room_label,
                       er.max_capacity, er.seat_rows, er.seat_cols, er.version
                FROM exam_rooms er
                JOIN exam_sessions es ON es.id = er.session_id
                JOIN exam_schedules esch ON esch.id = er.schedule_id
                JOIN subjects s ON s.id = esch.subject_id
                JOIN rooms rm ON rm.id = er.room_id
                WHERE er.session_id = ? AND er.id = ?
                """, (rs, i) -> mapRoomContext(rs), sessionId, examRoomId);
        if (list.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "EXAM_ROOM_NOT_FOUND", "Không tìm thấy phòng thi.");
        }
        return list.getFirst();
    }

    private static RoomSlotContext mapRoomContext(ResultSet rs) throws SQLException {
        return new RoomSlotContext(
                rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5),
                rs.getInt(6), rs.getString(7), rs.getString(8), rs.getString(9),
                rs.getDate(10).toLocalDate(), rs.getString(11),
                rs.getTime(12).toLocalTime(), rs.getTime(13).toLocalTime(), rs.getInt(14),
                rs.getLong(15), rs.getString(16), rs.getString(17),
                rs.getInt(18), rs.getString(19),
                rs.getInt(20), rs.getInt(21), rs.getInt(22), rs.getLong(23));
    }

    private List<ScheduleRow> loadRawSchedules(Long sessionId) {
        return jdbc.query("""
                SELECT esch.id, esch.session_id, esch.grade, esch.subject_id, s.name,
                       s.evaluation_mode, s.is_compulsory, esch.exam_date, esch.shift,
                       esch.start_time, esch.end_time, esch.duration_min, esch.version
                FROM exam_schedules esch
                JOIN subjects s ON s.id = esch.subject_id
                WHERE esch.session_id = ?
                ORDER BY esch.exam_date ASC, esch.start_time ASC, esch.grade ASC, esch.subject_id ASC
                """, (rs, i) -> new ScheduleRow(
                rs.getLong(1), rs.getLong(2), rs.getInt(3), rs.getString(4), rs.getString(5),
                rs.getString(6), rs.getBoolean(7), rs.getDate(8).toLocalDate(), rs.getString(9),
                rs.getTime(10).toLocalTime(), rs.getTime(11).toLocalTime(), rs.getInt(12), rs.getLong(13)), sessionId);
    }

    private List<ExamSlotDto> loadSlotDtos(Long sessionId) {
        return jdbc.query("""
                SELECT esch.id, esch.session_id, esch.grade, esch.subject_id, s.name,
                       s.evaluation_mode, s.is_compulsory, esch.exam_date, esch.shift,
                       esch.start_time, esch.end_time, esch.duration_min, esch.version,
                       (SELECT COUNT(*) FROM exam_rooms er WHERE er.schedule_id = esch.id) AS room_cnt,
                       (SELECT COUNT(*) FROM exam_candidates ec WHERE ec.schedule_id = esch.id) AS cand_cnt,
                       (SELECT COUNT(*) FROM exam_room_proctors erp JOIN exam_rooms er ON er.id = erp.exam_room_id WHERE er.schedule_id = esch.id) AS proc_cnt,
                       (SELECT COUNT(*) FROM exam_candidates ec WHERE ec.schedule_id = esch.id AND (ec.score_value IS NOT NULL OR ec.comment_value IS NOT NULL OR ec.attendance_status <> 'PRESENT')) AS scored_cnt,
                       (SELECT COUNT(*) FROM exam_candidates ec WHERE ec.schedule_id = esch.id AND ec.synced_to_gradebook = TRUE) AS synced_cnt
                FROM exam_schedules esch
                JOIN subjects s ON s.id = esch.subject_id
                WHERE esch.session_id = ?
                ORDER BY esch.exam_date ASC, esch.start_time ASC, esch.grade ASC, esch.subject_id ASC
                """, (rs, i) -> {
            LocalDate eDate = rs.getDate(8).toLocalDate();
            String shift = rs.getString(9);
            String evalMode = rs.getString(6);
            int grade = rs.getInt(3);
            int dur = rs.getInt(12);
            long sId = rs.getLong(2);
            return new ExamSlotDto(
                    rs.getLong(1), sId, sId, grade, grade,
                    rs.getString(4), rs.getString(5), evalMode, evaluationModeLabel(evalMode),
                    rs.getBoolean(7), eDate, eDate.getDayOfWeek().getValue(), dayLabel(eDate),
                    shift, shiftLabel(shift),
                    TIME_FMT.format(rs.getTime(10).toLocalTime()),
                    TIME_FMT.format(rs.getTime(11).toLocalTime()),
                    dur, dur,
                    rs.getInt(14), rs.getInt(15), rs.getInt(16), rs.getInt(17), rs.getInt(18),
                    rs.getLong(13));
        }, sessionId);
    }

    private String sessionSummarySelectSql() {
        return """
                SELECT es.id, es.code, es.name, es.exam_type,
                       es.academic_year_id, ay.name AS year_name,
                       es.term_id, t.term_number, t.name AS term_name,
                       es.start_date, es.end_date, es.max_students_per_room,
                       es.status, es.notes, es.version, es.created_at, es.updated_at,
                       (SELECT COUNT(DISTINCT subject_id) FROM exam_schedules WHERE session_id = es.id) AS subj_cnt,
                       (SELECT COUNT(*) FROM exam_schedules WHERE session_id = es.id) AS sch_cnt,
                       (SELECT COUNT(*) FROM exam_rooms WHERE session_id = es.id) AS rm_cnt,
                       (SELECT COUNT(*) FROM exam_registrations WHERE session_id = es.id) AS reg_cnt,
                       (SELECT COUNT(*) FROM exam_room_proctors erp JOIN exam_rooms er ON er.id = erp.exam_room_id WHERE er.session_id = es.id) AS proc_cnt
                FROM exam_sessions es
                JOIN academic_years ay ON ay.id = es.academic_year_id
                JOIN terms t ON t.id = es.term_id
                """;
    }

    private ExamSessionDto mapSessionDto(ResultSet rs) throws SQLException {
        String eType = rs.getString(4);
        String st = rs.getString(13);
        int schCnt = rs.getInt(19);
        int procCnt = rs.getInt(22);
        return new ExamSessionDto(
                rs.getLong(1), rs.getString(2), rs.getString(3),
                eType, examTypeLabel(eType),
                rs.getLong(5), rs.getString(6),
                rs.getLong(7), rs.getInt(8), rs.getString(9),
                st, statusLabel(st),
                rs.getDate(10).toLocalDate(), rs.getDate(11).toLocalDate(),
                rs.getInt(12),
                rs.getInt(18), schCnt, schCnt, rs.getInt(20), rs.getInt(21),
                procCnt, procCnt,
                rs.getString(14), rs.getLong(15),
                toOffset(toInstant(rs.getTimestamp(16))),
                toOffset(toInstant(rs.getTimestamp(17))));
    }

    private ExamSessionDto loadSessionDtoOrThrow(Long id) {
        List<ExamSessionDto> list = jdbc.query(
                sessionSummarySelectSql() + " WHERE es.id = ?",
                (rs, i) -> mapSessionDto(rs), id);
        if (list.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "EXAM_SESSION_NOT_FOUND", "Không tìm thấy kỳ thi tập trung.");
        }
        return list.getFirst();
    }

    private SessionRow loadSessionRow(Long id) {
        return loadSessionRowInternal(id, false);
    }

    private SessionRow loadSessionRowForUpdate(Long id) {
        return loadSessionRowInternal(id, true);
    }

    private SessionRow loadSessionRowInternal(Long id, boolean forUpdate) {
        String sql = """
                SELECT es.id, es.code, es.name, es.exam_type,
                       es.academic_year_id, ay.name, es.term_id, t.term_number, t.name,
                       es.start_date, es.end_date, es.max_students_per_room,
                       es.status, es.notes, es.version, es.created_at, es.updated_at
                FROM exam_sessions es
                JOIN academic_years ay ON ay.id = es.academic_year_id
                JOIN terms t ON t.id = es.term_id
                WHERE es.id = ?
                """ + (forUpdate ? " FOR UPDATE OF es" : "");
        List<SessionRow> list = jdbc.query(sql, (rs, i) -> new SessionRow(
                rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4),
                rs.getLong(5), rs.getString(6), rs.getLong(7), rs.getInt(8), rs.getString(9),
                rs.getDate(10).toLocalDate(), rs.getDate(11).toLocalDate(),
                rs.getInt(12), rs.getString(13), rs.getString(14), rs.getLong(15),
                toInstant(rs.getTimestamp(16)), toInstant(rs.getTimestamp(17))), id);
        if (list.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "EXAM_SESSION_NOT_FOUND", "Không tìm thấy kỳ thi tập trung.");
        }
        return list.getFirst();
    }

    private void recordAudit(UserPrincipal actor, String action, String resourceId) {
        if (audit != null && actor != null && actor.getId() != null) {
            audit.record(actor.getId().toString(), "USER", action, "EXAM_SESSION",
                    resourceId, null, null, null, "SUCCESS");
        }
    }
}
