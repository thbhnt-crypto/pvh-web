package vn.edu.thptphanvanhon.backend.modules.lessonlog;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.ClassEntity;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Term;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.ClassEntityRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.SubjectRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.TermRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.lessonlog.LessonLogDtos.*;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

/**
 * Service implementing Electronic Lesson Log (Sổ đầu bài điện tử),
 * PPCT suggestions, Teaching Schedule (Lịch báo giảng), Week Approvals,
 * Unlock Requests, and TT22 Condition 1 session attendance sync.
 */
@Service
@Transactional(readOnly = true)
public class LessonLogService {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter VN_DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final String[] MANAGER_ROLES = {
            "principal", "vice_principal", "hieu_truong", "pho_hieu_truong", "giao_vu", "admin"
    };
    private static final String[] TEACHER_ROLES = {
            "teacher", "gv_bomon", "gv_chunhiem", "to_truong", "to_pho"
    };

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final TermRepository terms;
    private final ClassEntityRepository classes;
    private final SubjectRepository subjects;
    private final AcademicAccess access;
    private final AuditService audit;

    public LessonLogService(
            JdbcTemplate jdbc,
            NamedParameterJdbcTemplate namedJdbc,
            TermRepository terms,
            ClassEntityRepository classes,
            SubjectRepository subjects,
            AcademicAccess access,
            AuditService audit) {
        this.jdbc = jdbc;
        this.namedJdbc = namedJdbc;
        this.terms = terms;
        this.classes = classes;
        this.subjects = subjects;
        this.access = access;
        this.audit = audit;
    }

    private record TermWeek(
            int weekNumber,
            LocalDate rawMonday,
            LocalDate rawSaturday,
            LocalDate startDate,
            LocalDate endDate) {}

    private record NormalizedAbsence(
            Long studentId,
            String absenceStatus,
            String reason) {}

    private record FullSessionAbsence(
            Long studentId,
            String status,
            String reason) {}

    private record LockedEntryContext(
            Long id,
            Long termId,
            Long classId,
            Long weekId,
            String weekStatus,
            LocalDate lessonDate,
            int dayOfWeek,
            String session,
            int periodNo,
            String subjectId,
            String kind,
            String lessonMode,
            Long scheduledTeacherId,
            Long actualTeacherId,
            Long roomId,
            Integer ppctLessonNo,
            String plannedTitle,
            String lessonTitle,
            String comment,
            String rating,
            String status,
            long version) {}

    private record WeekMetaRow(
            Long id,
            Long classId,
            String className,
            int grade,
            Long homeroomTeacherId,
            String homeroomTeacherName,
            Long termId,
            int termNumber,
            String termName,
            int weekNumber,
            LocalDate weekStart,
            LocalDate weekEnd,
            String status,
            String homeroomNote,
            String approvedByName,
            Instant approvedAt,
            String reviewNotes,
            String reopenedByName,
            Instant reopenedAt,
            String reopenReason,
            long version) {}

    private boolean isManager(UserPrincipal p) {
        return access.role(p, MANAGER_ROLES);
    }

    private boolean isTeacher(UserPrincipal p) {
        return access.role(p, TEACHER_ROLES);
    }

    private void assertStaffOrTeacher(UserPrincipal p) {
        if (!isManager(p) && !isTeacher(p)) {
            throw forbidden("Chỉ giáo viên, Giáo vụ hoặc Ban Giám hiệu được truy cập sổ đầu bài điện tử.");
        }
    }

    private void assertManager(UserPrincipal p) {
        if (!isManager(p)) {
            throw forbidden("Chỉ Giáo vụ hoặc Ban Giám hiệu được thực hiện thao tác quản trị sổ đầu bài này.");
        }
    }

    private static AppException forbidden(String message) {
        return new AppException(HttpStatus.FORBIDDEN, "LESSON_LOG_FORBIDDEN", message);
    }

    private static OffsetDateTime toOffset(Instant instant) {
        return instant == null ? null : instant.atZone(VN_ZONE).toOffsetDateTime();
    }

    private static Instant toInstant(Timestamp ts) {
        return ts == null ? null : ts.toInstant();
    }

    public static String dayLabel(int dayOfWeek) {
        return switch (dayOfWeek) {
            case 1 -> "Thứ Hai";
            case 2 -> "Thứ Ba";
            case 3 -> "Thứ Tư";
            case 4 -> "Thứ Năm";
            case 5 -> "Thứ Sáu";
            case 6 -> "Thứ Bảy";
            case 7 -> "Chủ Nhật";
            default -> "Thứ " + (dayOfWeek + 1);
        };
    }

    public static String sessionLabel(String session) {
        return "AFTERNOON".equals(session) ? "Buổi chiều" : "Buổi sáng";
    }

    public static String weekStatusLabel(String status) {
        if ("APPROVED".equals(status)) {
            return "Đã duyệt khóa";
        }
        if ("UNLOCK_REQUESTED".equals(status)) {
            return "Đang chờ mở khóa";
        }
        return "Đang mở ghi sổ";
    }

    public static String entryStatusLabel(String status) {
        if (status == null) {
            return "Chưa ghi";
        }
        return switch (status) {
            case "SIGNED" -> "Đã ký sổ";
            case "RECORDED" -> "Đã ghi nháp";
            default -> "Chưa ghi";
        };
    }

    public static String lessonModeLabel(String mode) {
        if (mode == null) {
            return "Chính khóa";
        }
        return switch (mode) {
            case "SUBSTITUTE" -> "Dạy thay";
            case "MAKEUP" -> "Dạy bù";
            default -> "Chính khóa";
        };
    }

    public static String kindLabel(String kind) {
        if (kind == null) {
            return "Tiết học";
        }
        return switch (kind) {
            case "SALUTE" -> "Chào cờ";
            case "HOMEROOM" -> "Sinh hoạt lớp";
            default -> "Tiết học";
        };
    }

    public static String ratingLabel(String rating) {
        if (rating == null) {
            return null;
        }
        return switch (rating) {
            case "A" -> "Loại A (Tốt)";
            case "B" -> "Loại B (Khá)";
            case "C" -> "Loại C (Đạt)";
            case "D" -> "Loại D (Chưa đạt)";
            default -> rating;
        };
    }

    public static String absenceTypeFromStatus(String absenceStatus) {
        return "UNEXCUSED_ABSENCE".equals(absenceStatus) ? "UNEXCUSED" : "EXCUSED";
    }

    public static String absenceTypeLabel(String absenceType) {
        return "UNEXCUSED".equals(absenceType) ? "Vắng không phép" : "Vắng có phép";
    }

    public static String absenceStatusLabel(String status) {
        if (status == null) {
            return "";
        }
        return switch (status) {
            case "EXCUSED_ABSENCE" -> "Vắng có phép";
            case "UNEXCUSED_ABSENCE" -> "Vắng không phép";
            case "LATE" -> "Đi học trễ";
            default -> status;
        };
    }

    public static String unlockStatusLabel(String status) {
        if (status == null) {
            return "";
        }
        return switch (status) {
            case "APPROVED" -> "Đã chấp thuận mở khóa";
            case "REJECTED" -> "Từ chối";
            default -> "Chờ duyệt";
        };
    }

    private static String defaultSaluteTitle(int weekNumber) {
        return "HĐTN - Sinh hoạt dưới cờ tuần " + weekNumber + ": Chủ điểm thanh niên học đường";
    }

    private static String defaultHomeroomTitle(int weekNumber) {
        return "HĐTN - Sinh hoạt lớp tuần " + weekNumber + ": Sơ kết thi đua & phương hướng tuần tới";
    }

    // =========================================================================
    // A.1. Danh mục tuần học của học kỳ
    // =========================================================================

    public List<LessonWeekDto> listWeeks(Long termId, UserPrincipal p) {
        assertStaffOrTeacher(p);
        Term term = resolveTerm(termId);
        List<TermWeek> weeks = computeTermWeeks(term);
        LocalDate today = LocalDate.now(VN_ZONE);

        List<LessonWeekDto> dtos = new ArrayList<>(weeks.size());
        for (TermWeek w : weeks) {
            LocalDate sundayCap = w.rawMonday().plusDays(6).isAfter(term.getEndDate())
                    ? term.getEndDate()
                    : w.rawMonday().plusDays(6);
            boolean current = !today.isBefore(w.startDate()) && !today.isAfter(sundayCap);
            String label = "Tuần " + w.weekNumber()
                    + " (" + VN_DATE_FMT.format(w.startDate())
                    + " - " + VN_DATE_FMT.format(w.endDate()) + ")";
            dtos.add(new LessonWeekDto(w.weekNumber(), w.startDate(), w.endDate(), label, current));
        }
        return dtos;
    }

    private List<TermWeek> computeTermWeeks(Term term) {
        LocalDate termStart = term.getStartDate();
        LocalDate termEnd = term.getEndDate();
        LocalDate firstMonday = termStart.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        List<TermWeek> result = new ArrayList<>();
        int weekNumber = 1;
        for (long k = 0; ; k++) {
            LocalDate rawMon = firstMonday.plusWeeks(k);
            if (rawMon.isAfter(termEnd)) {
                break;
            }
            LocalDate rawSat = rawMon.plusDays(5);
            if (rawSat.isBefore(termStart)) {
                continue;
            }
            LocalDate startDate = rawMon.isBefore(termStart) ? termStart : rawMon;
            LocalDate endDate = rawSat.isAfter(termEnd) ? termEnd : rawSat;
            result.add(new TermWeek(weekNumber++, rawMon, rawSat, startDate, endDate));
        }
        return result;
    }

    // =========================================================================
    // A.2. Tiết dạy của Giáo viên (hôm nay / theo tuần / khoảng ngày)
    // =========================================================================

    @Transactional
    public List<LessonLogEntryDto> getMyLessons(
            Long termId,
            Integer weekNumber,
            LocalDate date,
            LocalDate lessonDate,
            LocalDate fromDate,
            LocalDate toDate,
            UserPrincipal p) {
        assertStaffOrTeacher(p);
        LocalDate singleDate = lessonDate != null ? lessonDate : date;

        if (singleDate != null) {
            if (singleDate.getDayOfWeek() == DayOfWeek.SUNDAY) {
                return List.of();
            }
            Term term = resolveTermForDate(termId, null, singleDate);
            TermWeek tw = resolveTermWeekForDate(term, singleDate);
            if (tw != null) {
                ensureSchoolWeekGenerated(term, tw);
            }
            return loadTeacherLessons(term.getId(), singleDate, singleDate, p.getId());
        }

        if (fromDate != null || toDate != null) {
            LocalDate effFrom = fromDate != null ? fromDate : toDate;
            LocalDate effTo = toDate != null ? toDate : fromDate;
            if (effFrom.isAfter(effTo)) {
                throw invalid("Từ ngày không được lớn hơn đến ngày.");
            }
            Term term = resolveTermForDate(termId, null, effFrom);
            for (TermWeek tw : resolveTermWeeksInRange(term, effFrom, effTo)) {
                ensureSchoolWeekGenerated(term, tw);
            }
            return loadTeacherLessons(term.getId(), effFrom, effTo, p.getId());
        }

        if (weekNumber != null) {
            Term term = resolveTerm(termId);
            TermWeek tw = resolveTermWeekByNumber(term, weekNumber);
            ensureSchoolWeekGenerated(term, tw);
            return loadTeacherLessons(term.getId(), tw.startDate(), tw.endDate(), p.getId());
        }

        LocalDate today = LocalDate.now(VN_ZONE);
        if (today.getDayOfWeek() == DayOfWeek.SUNDAY) {
            return List.of();
        }
        Term term = resolveTermForDate(termId, null, today);
        TermWeek tw = resolveTermWeekForDate(term, today);
        if (tw != null) {
            ensureSchoolWeekGenerated(term, tw);
        }
        return loadTeacherLessons(term.getId(), today, today, p.getId());
    }

    private List<LessonLogEntryDto> loadTeacherLessons(Long termId, LocalDate fromDate, LocalDate toDate, Long teacherId) {
        return loadEntryDtos("""
                WHERE l.term_id = :termId
                  AND l.lesson_date BETWEEN :fromDate AND :toDate
                  AND (
                      l.actual_teacher_id = :teacherId
                      OR l.scheduled_teacher_id = :teacherId
                      OR (l.kind IN ('SALUTE', 'HOMEROOM')
                          AND l.actual_teacher_id IS NULL
                          AND l.scheduled_teacher_id IS NULL
                          AND c.homeroom_teacher_id = :teacherId)
                  )
                ORDER BY l.lesson_date ASC, (l.session = 'MORNING') DESC, l.period_no ASC, c.grade_level ASC, c.name ASC
                """,
                new MapSqlParameterSource()
                        .addValue("termId", termId)
                        .addValue("fromDate", fromDate)
                        .addValue("toDate", toDate)
                        .addValue("teacherId", teacherId),
                teacherId);
    }

    @Transactional
    public MyTodayDto getMyToday(LocalDate date, UserPrincipal p) {
        assertStaffOrTeacher(p);
        LocalDate targetDate = date != null ? date : LocalDate.now(VN_ZONE);
        int dow = targetDate.getDayOfWeek().getValue();
        if (dow == 7) {
            return new MyTodayDto(targetDate, 7, dayLabel(7), List.of(), Map.of());
        }

        List<LessonLogEntryDto> entries = getMyLessons(null, null, targetDate, null, null, null, p);
        Set<Long> classIds = entries.stream()
                .map(LessonLogEntryDto::classId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Map<String, List<RosterStudentDto>> rosters = loadClassRostersByStringKey(classIds);

        return new MyTodayDto(targetDate, dow, dayLabel(dow), entries, rosters);
    }

    // =========================================================================
    // A.3. Gợi ý Phân phối chương trình (PPCT)
    // =========================================================================

    public List<PpctSuggestionDto> getPpctSuggestions(
            String subjectId, Integer gradeLevel, Integer grade, Long termId, Integer termNumber, UserPrincipal p) {
        assertStaffOrTeacher(p);
        Integer effectiveGrade = gradeLevel != null ? gradeLevel : grade;
        if (effectiveGrade != null && (effectiveGrade < 10 || effectiveGrade > 12)) {
            throw invalid("Khối lớp phải từ 10 đến 12.");
        }

        int effectiveTermNumber;
        if (termNumber != null) {
            if (termNumber != 1 && termNumber != 2) {
                throw invalid("Học kỳ phải nhận giá trị 1 hoặc 2.");
            }
            effectiveTermNumber = termNumber;
        } else if (termId != null) {
            effectiveTermNumber = required(terms.findById(termId)).getTermNumber();
        } else {
            effectiveTermNumber = terms.findByIsCurrentTrue().map(Term::getTermNumber).orElse(1);
        }

        String normSubj = subjectId.trim().toUpperCase(Locale.ROOT);
        required(subjects.findById(normSubj));

        return namedJdbc.query("""
                SELECT cl.id, cl.subject_id, s.name AS subject_name, cl.grade, cl.term_number,
                       cl.lesson_no, cl.lesson_title, cl.chapter_title, cl.notes
                FROM curriculum_lessons cl
                JOIN subjects s ON s.id = cl.subject_id
                WHERE cl.subject_id = :subjectId
                  AND cl.term_number = :termNumber
                  AND (CAST(:grade AS SMALLINT) IS NULL OR cl.grade = :grade)
                ORDER BY cl.grade ASC, cl.lesson_no ASC
                """,
                new MapSqlParameterSource()
                        .addValue("subjectId", normSubj)
                        .addValue("termNumber", effectiveTermNumber)
                        .addValue("grade", effectiveGrade),
                (rs, i) -> {
                    int g = rs.getInt(4);
                    int no = rs.getInt(6);
                    return new PpctSuggestionDto(
                            rs.getLong(1),
                            rs.getString(2),
                            rs.getString(3),
                            g,
                            g,
                            rs.getInt(5),
                            no,
                            no,
                            rs.getString(7),
                            rs.getString(8),
                            rs.getString(9),
                            1);
                });
    }

    // =========================================================================
    // A.4. Ghi bài, điểm danh vắng tiết & ký sổ đầu bài
    // =========================================================================

    @Transactional
    public LessonLogEntryDto upsertSlotEntry(SaveLessonEntryInput input, UserPrincipal p) {
        assertStaffOrTeacher(p);
        if (input.entryId() != null) {
            return recordEntry(input.entryId(), input, p);
        }
        if (input.classId() == null || input.lessonDate() == null
                || blankToNull(input.session()) == null || input.periodNo() == null) {
            throw invalid("Vui lòng cung cấp đầy đủ lớp học, ngày dạy, buổi học và tiết học.");
        }
        if (input.lessonDate().getDayOfWeek() == DayOfWeek.SUNDAY) {
            throw invalid("Không có tiết học chính khóa vào Chủ Nhật.");
        }

        ClassEntity schoolClass = required(classes.findById(input.classId()));
        Term term = resolveTermForDate(input.termId(), schoolClass, input.lessonDate());
        if (!schoolClass.getAcademicYear().getId().equals(term.getAcademicYear().getId())) {
            throw invalid("Lớp và học kỳ không thuộc cùng năm học.");
        }

        TermWeek tw = resolveTermWeekForDate(term, input.lessonDate());
        if (tw != null) {
            ensureClassWeekGenerated(term, schoolClass.getId(), tw);
        }

        Long foundId = jdbc.query("""
                SELECT id FROM lesson_logs
                WHERE class_id = ? AND lesson_date = ? AND session = ? AND period_no = ?
                """, rs -> rs.next() ? rs.getLong(1) : null,
                schoolClass.getId(), input.lessonDate(), input.session().trim().toUpperCase(Locale.ROOT), input.periodNo());
        if (foundId == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "LESSON_LOG_NOT_FOUND",
                    "Không tìm thấy tiết học theo thời khóa biểu tại khung giờ đã chọn.");
        }
        return recordEntry(foundId, input, p);
    }

    @Transactional
    public LessonLogEntryDto recordEntry(Long entryId, SaveLessonEntryInput input, UserPrincipal p) {
        LockedEntryContext ctx = lockEntryForUpdate(entryId);
        assertSlotTeacher(ctx, p);
        assertWeekOpen(ctx.weekStatus());
        if (input.version() != null) {
            version(input.version(), ctx.version());
        }

        String trimmedTitle = blankToNull(input.lessonTitle() != null ? input.lessonTitle() : input.topic());
        if (trimmedTitle == null) {
            throw invalid("Vui lòng nhập tên bài dạy trước khi lưu sổ đầu bài.");
        }
        if (trimmedTitle.length() > 300) {
            throw invalid("Tên bài dạy không được vượt quá 300 ký tự.");
        }

        String trimmedComment = blankToNull(input.comment());
        String nextRating = blankToNull(input.rating());
        Integer nextPpct = input.ppctNumber() != null
                ? input.ppctNumber()
                : (input.ppctLessonNo() != null ? input.ppctLessonNo() : ctx.ppctLessonNo());

        List<LessonAbsenceInput> rawAbsences = (input.absences() != null && !input.absences().isEmpty())
                ? input.absences()
                : (input.absentStudents() != null ? input.absentStudents() : List.of());
        List<NormalizedAbsence> normalizedAbsences = normalizeAndValidateClassAbsences(ctx.classId(), rawAbsences);

        int absentCount = normalizedAbsences.size();
        boolean signNow = Boolean.TRUE.equals(input.sign()) || Boolean.TRUE.equals(input.signed());
        String nextStatus = signNow ? "SIGNED" : "RECORDED";
        Long signedBy = signNow ? p.getId() : null;
        Timestamp signedAt = signNow ? Timestamp.from(Instant.now()) : null;

        int updated = jdbc.update("""
                UPDATE lesson_logs
                SET ppct_lesson_no = ?,
                    lesson_title = ?,
                    comment = ?,
                    rating = ?,
                    absent_count = ?,
                    status = ?,
                    signed_by = ?,
                    signed_at = ?,
                    version = version + 1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND version = ?
                """,
                nextPpct, trimmedTitle, trimmedComment, nextRating, absentCount,
                nextStatus, signedBy, signedAt, entryId, ctx.version());
        if (updated != 1) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Tiết sổ đầu bài đã được cập nhật trước đó. Vui lòng tải lại trước khi lưu.");
        }

        jdbc.update("DELETE FROM lesson_log_absences WHERE lesson_log_id = ?", entryId);
        for (NormalizedAbsence abs : normalizedAbsences) {
            jdbc.update("""
                    INSERT INTO lesson_log_absences (lesson_log_id, student_id, absence_status, reason)
                    VALUES (?, ?, ?, ?)
                    """, entryId, abs.studentId(), abs.absenceStatus(), abs.reason());
        }

        syncSessionAttendanceFromLessonLogs(ctx.classId(), ctx.lessonDate(), ctx.session());
        recordAudit(p, signNow ? "LESSON_LOG_SIGNED" : "LESSON_LOG_RECORDED", entryId.toString());

        return loadSingleEntryDto(entryId, p.getId());
    }

    @Transactional
    public LessonLogEntryDto signEntry(Long entryId, SignLessonLogInput input, UserPrincipal p) {
        LockedEntryContext ctx = lockEntryForUpdate(entryId);
        assertSlotTeacher(ctx, p);
        assertWeekOpen(ctx.weekStatus());
        if (input != null && input.version() != null) {
            version(input.version(), ctx.version());
        }

        String effectiveTitle = blankToNull(ctx.lessonTitle());
        if (effectiveTitle == null) {
            effectiveTitle = blankToNull(ctx.plannedTitle());
        }
        if (effectiveTitle == null) {
            throw invalid("Vui lòng nhập tên bài dạy trước khi ký sổ đầu bài.");
        }
        String effectiveRating = ctx.rating() != null ? ctx.rating() : "A";

        int updated = jdbc.update("""
                UPDATE lesson_logs
                SET lesson_title = ?,
                    rating = ?,
                    status = 'SIGNED',
                    signed_by = ?,
                    signed_at = CURRENT_TIMESTAMP,
                    version = version + 1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND version = ?
                """, effectiveTitle, effectiveRating, p.getId(), entryId, ctx.version());
        if (updated != 1) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Tiết sổ đầu bài đã được cập nhật trước đó. Vui lòng tải lại.");
        }

        syncSessionAttendanceFromLessonLogs(ctx.classId(), ctx.lessonDate(), ctx.session());
        recordAudit(p, "LESSON_LOG_SIGNED", entryId.toString());
        return loadSingleEntryDto(entryId, p.getId());
    }

    // =========================================================================
    // A.5. Xem Sổ đầu bài lớp theo tuần (dạng lưới sổ giấy)
    // =========================================================================

    @Transactional
    public ClassWeekDto getClassWeek(
            Long classId,
            Long termId,
            Integer weekNumber,
            LocalDate fromDate,
            LocalDate toDate,
            LocalDate weekStart,
            UserPrincipal p) {
        ClassEntity schoolClass = required(classes.findById(classId));
        LocalDate anchorDate = fromDate != null ? fromDate : weekStart;
        Term term = resolveTermForClass(termId, schoolClass, anchorDate);
        assertCanReadClassWeek(p, schoolClass, term);

        Long weekId = resolveAndEnsureClassWeekId(term, classId, weekNumber, anchorDate);
        return buildClassWeekDto(weekId, p);
    }

    // =========================================================================
    // A.6. Lịch báo giảng tuần của Giáo viên (in được A4)
    // =========================================================================

    @Transactional
    public List<TeachingScheduleRowDto> getTeachingSchedule(
            Long termId,
            Integer weekNumber,
            Long teacherId,
            LocalDate fromDate,
            LocalDate toDate,
            LocalDate weekStart,
            UserPrincipal p) {
        assertStaffOrTeacher(p);
        Long targetTeacherId = resolveReadableScheduleTeacherId(teacherId, p);
        LocalDate anchorDate = fromDate != null ? fromDate : weekStart;
        Term term = anchorDate != null
                ? resolveTermForDate(termId, null, anchorDate)
                : resolveTerm(termId);

        LocalDate rangeStart;
        LocalDate rangeEnd;
        if (anchorDate != null) {
            TermWeek tw = resolveTermWeekForDate(term, anchorDate);
            if (tw != null) {
                ensureSchoolWeekGenerated(term, tw);
                rangeStart = fromDate != null ? fromDate : tw.startDate();
                rangeEnd = toDate != null ? toDate : tw.endDate();
            } else {
                rangeStart = anchorDate;
                rangeEnd = toDate != null ? toDate : anchorDate;
            }
        } else if (weekNumber != null) {
            TermWeek tw = resolveTermWeekByNumber(term, weekNumber);
            ensureSchoolWeekGenerated(term, tw);
            rangeStart = tw.startDate();
            rangeEnd = tw.endDate();
        } else {
            TermWeek tw = resolveDefaultCurrentTermWeek(term);
            ensureSchoolWeekGenerated(term, tw);
            rangeStart = tw.startDate();
            rangeEnd = tw.endDate();
        }

        List<LessonLogEntryDto> rawEntries = loadEntryDtos("""
                WHERE l.term_id = :termId
                  AND l.lesson_date BETWEEN :rangeStart AND :rangeEnd
                  AND (
                      COALESCE(l.actual_teacher_id, l.scheduled_teacher_id) = :teacherId
                      OR (l.kind IN ('SALUTE', 'HOMEROOM')
                          AND l.actual_teacher_id IS NULL
                          AND l.scheduled_teacher_id IS NULL
                          AND c.homeroom_teacher_id = :teacherId)
                  )
                ORDER BY l.day_of_week ASC, (l.session = 'MORNING') DESC, l.period_no ASC, c.grade_level ASC, c.name ASC
                """,
                new MapSqlParameterSource()
                        .addValue("termId", term.getId())
                        .addValue("rangeStart", rangeStart)
                        .addValue("rangeEnd", rangeEnd)
                        .addValue("teacherId", targetTeacherId),
                p.getId());

        return rawEntries.stream().map(LessonLogService::toTeachingScheduleRowDto).toList();
    }

    @Transactional
    public TeachingPlanWeekDto getTeachingPlan(
            LocalDate weekStart, Long termId, Integer weekNumber, Long teacherId, UserPrincipal p) {
        assertStaffOrTeacher(p);
        Long targetTeacherId = resolveReadableScheduleTeacherId(teacherId, p);
        Map<String, Object> teacherRow = loadUserBasic(targetTeacherId);

        Term term = weekStart != null ? resolveTermForDate(termId, null, weekStart) : resolveTerm(termId);
        TermWeek tw = weekStart != null
                ? resolveTermWeekForDate(term, weekStart)
                : (weekNumber != null ? resolveTermWeekByNumber(term, weekNumber) : resolveDefaultCurrentTermWeek(term));
        if (tw == null) {
            throw invalid("Ngày chọn không nằm trong học kỳ.");
        }
        ensureSchoolWeekGenerated(term, tw);

        List<LessonLogEntryDto> rawEntries = loadEntryDtos("""
                WHERE l.term_id = :termId
                  AND l.lesson_date BETWEEN :weekStart AND :weekEnd
                  AND (
                      COALESCE(l.actual_teacher_id, l.scheduled_teacher_id) = :teacherId
                      OR (l.kind IN ('SALUTE', 'HOMEROOM')
                          AND l.actual_teacher_id IS NULL
                          AND l.scheduled_teacher_id IS NULL
                          AND c.homeroom_teacher_id = :teacherId)
                  )
                ORDER BY l.day_of_week ASC, (l.session = 'MORNING') DESC, l.period_no ASC, c.grade_level ASC, c.name ASC
                """,
                new MapSqlParameterSource()
                        .addValue("termId", term.getId())
                        .addValue("weekStart", tw.startDate())
                        .addValue("weekEnd", tw.endDate())
                        .addValue("teacherId", targetTeacherId),
                p.getId());

        int weekNo = rawEntries.isEmpty() ? tw.weekNumber() : rawEntries.getFirst().weekNumber();
        List<TeachingPlanEntryDto> planEntries = rawEntries.stream()
                .map(LessonLogService::toTeachingPlanEntryDto)
                .toList();

        String code = (String) teacherRow.get("code");
        return new TeachingPlanWeekDto(
                targetTeacherId,
                code == null || code.isEmpty() ? null : code,
                (String) teacherRow.get("fullName"),
                term.getId(),
                term.getTermNumber(),
                term.getName(),
                term.getAcademicYear().getName(),
                weekNo,
                tw.startDate(),
                tw.endDate(),
                planEntries.size(),
                planEntries);
    }

    @Transactional
    public TeachingScheduleRowDto updateTeachingScheduleEntry(Long entryId, UpdateTeachingPlanInput input, UserPrincipal p) {
        LessonLogEntryDto updated = updateTeachingPlanInternal(entryId, input, p);
        return toTeachingScheduleRowDto(updated);
    }

    @Transactional
    public TeachingPlanEntryDto updateTeachingPlanEntry(Long entryId, UpdateTeachingPlanInput input, UserPrincipal p) {
        LessonLogEntryDto updated = updateTeachingPlanInternal(entryId, input, p);
        return toTeachingPlanEntryDto(updated);
    }

    private LessonLogEntryDto updateTeachingPlanInternal(Long entryId, UpdateTeachingPlanInput input, UserPrincipal p) {
        LockedEntryContext ctx = lockEntryForUpdate(entryId);
        assertSlotTeacher(ctx, p);
        assertWeekOpen(ctx.weekStatus());
        if (input.version() != null) {
            version(input.version(), ctx.version());
        }

        String trimmedPlan = blankToNull(input.plannedTitle() != null ? input.plannedTitle() : input.lessonTitle());
        if (trimmedPlan == null) {
            throw invalid("Vui lòng nhập tên bài dạy dự kiến.");
        }
        String trimmedAids = blankToNull(input.teachingAids() != null ? input.teachingAids() : input.notes());
        Integer nextPpct = input.ppctNumber() != null
                ? input.ppctNumber()
                : (input.ppctLessonNo() != null ? input.ppctLessonNo() : ctx.ppctLessonNo());

        int updated = jdbc.update("""
                UPDATE lesson_logs
                SET ppct_lesson_no = ?,
                    planned_title = ?,
                    teaching_aids = ?,
                    version = version + 1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND version = ?
                """, nextPpct, trimmedPlan, trimmedAids, entryId, ctx.version());
        if (updated != 1) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Kế hoạch báo giảng đã được cập nhật trước đó. Vui lòng tải lại.");
        }

        recordAudit(p, "TEACHING_PLAN_UPDATED", entryId.toString());
        return loadSingleEntryDto(entryId, p.getId());
    }

    // =========================================================================
    // A.7. Dạy thay, Dạy bù, Duyệt tuần & Mở khóa sửa sau duyệt
    // =========================================================================

    @Transactional
    public LessonLogEntryDto assignSubstitute(Long entryId, Long actualTeacherId, String reason, UserPrincipal actor) {
        return assignSubstitute(entryId, new SubstituteLessonInput(actualTeacherId, null, "SUBSTITUTE", reason), actor);
    }

    @Transactional
    public LessonLogEntryDto assignSubstitute(Long entryId, SubstituteLessonInput input, UserPrincipal p) {
        assertManager(p);
        Long targetTeacherId = input.actualTeacherId() != null ? input.actualTeacherId() : input.teacherId();
        if (targetTeacherId == null) {
            throw invalid("Vui lòng chọn giáo viên thực dạy.");
        }

        LockedEntryContext ctx = lockEntryForUpdate(entryId);
        assertWeekOpen(ctx.weekStatus());
        if ("SIGNED".equals(ctx.status())) {
            throw new AppException(HttpStatus.CONFLICT, "LESSON_ALREADY_SIGNED",
                    "Tiết học này đã được giáo viên ký sổ đầu bài, không thể phân công lại dạy thay.");
        }

        String substituteName = requireActiveTeacherName(targetTeacherId);
        Term term = required(terms.findById(ctx.termId()));
        TermWeek tw = resolveTermWeekForDate(term, ctx.lessonDate());
        if (tw != null) {
            ensureSchoolWeekGenerated(term, tw);
        }

        checkTeacherSlotConflict(
                term.getId(), ctx.lessonDate(), ctx.dayOfWeek(), ctx.session(), ctx.periodNo(),
                targetTeacherId, entryId, substituteName, "SUBSTITUTE_TEACHER_CONFLICT");

        String requestedType = blankToNull(input.deliveryType());
        boolean restoredToScheduled = Objects.equals(ctx.scheduledTeacherId(), targetTeacherId)
                && !"MAKEUP".equalsIgnoreCase(requestedType);
        String nextMode = restoredToScheduled
                ? "REGULAR"
                : ("MAKEUP".equalsIgnoreCase(requestedType) ? "MAKEUP" : "SUBSTITUTE");
        String trimmedReason = blankToNull(input.reason());
        String nextReason = restoredToScheduled
                ? null
                : (trimmedReason != null ? trimmedReason : "Phân công dạy thay");

        jdbc.update("""
                UPDATE lesson_logs
                SET actual_teacher_id = ?,
                    lesson_mode = ?,
                    substitute_reason = ?,
                    version = version + 1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, targetTeacherId, nextMode, nextReason, entryId);

        Map<String, Object> beforeAudit = new LinkedHashMap<>();
        beforeAudit.put("actualTeacherId", Objects.toString(ctx.actualTeacherId(), ""));
        beforeAudit.put("lessonMode", ctx.lessonMode());
        Map<String, Object> afterAudit = new LinkedHashMap<>();
        afterAudit.put("actualTeacherId", targetTeacherId);
        afterAudit.put("lessonMode", nextMode);
        afterAudit.put("reason", Objects.toString(nextReason, ""));
        audit.recordChange(p.getId().toString(), "USER", "LESSON_SUBSTITUTE_ASSIGNED", "LESSON_LOG",
                entryId.toString(), beforeAudit, afterAudit);

        return loadSingleEntryDto(entryId, p.getId());
    }

    @Transactional
    public LessonLogEntryDto createMakeupLesson(CreateMakeupLessonInput input, UserPrincipal p) {
        assertManager(p);
        int dow = input.lessonDate().getDayOfWeek().getValue();
        if (dow > 6) {
            throw invalid("Không thể xếp tiết dạy bù vào Chủ Nhật.");
        }
        ClassEntity schoolClass = required(classes.findById(input.classId()));
        String normSubj = input.subjectId().trim().toUpperCase(Locale.ROOT);
        required(subjects.findById(normSubj));
        String teacherName = requireActiveTeacherName(input.actualTeacherId());

        Boolean validPeriod = jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM timetable_periods WHERE session = ? AND period_no = ?)",
                Boolean.class, input.session(), input.periodNo());
        if (!Boolean.TRUE.equals(validPeriod)) {
            throw invalid("Tiết học không thuộc khung tiết chuẩn của nhà trường.");
        }

        Long effectiveRoomId = input.roomId() != null ? input.roomId() : schoolClass.getRoomId();
        if (effectiveRoomId != null) {
            Boolean roomExists = jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM rooms WHERE id = ?)", Boolean.class, effectiveRoomId);
            if (!Boolean.TRUE.equals(roomExists)) {
                throw new AppException(HttpStatus.NOT_FOUND, "ROOM_NOT_FOUND", "Không tìm thấy phòng học đã chọn.");
            }
        }

        Term term = resolveTermForDate(null, schoolClass, input.lessonDate());
        TermWeek tw = resolveTermWeekForDate(term, input.lessonDate());
        if (tw == null) {
            throw invalid("Ngày dạy bù không nằm trong khoảng thời gian của học kỳ.");
        }
        ensureSchoolWeekGenerated(term, tw);
        Long weekId = ensureClassWeekGenerated(term, schoolClass.getId(), tw);

        String weekStatus = jdbc.queryForObject(
                "SELECT status FROM lesson_log_weeks WHERE id = ? FOR UPDATE", String.class, weekId);
        assertWeekOpen(weekStatus);

        Boolean classSlotTaken = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM lesson_logs
                    WHERE class_id = ? AND lesson_date = ? AND session = ? AND period_no = ?
                )
                """, Boolean.class, schoolClass.getId(), input.lessonDate(), input.session(), input.periodNo());
        if (Boolean.TRUE.equals(classSlotTaken)) {
            throw new AppException(HttpStatus.CONFLICT, "MAKEUP_SLOT_CONFLICT",
                    "Lớp " + schoolClass.getName() + " đã có tiết học tại "
                            + sessionLabel(input.session()) + " Tiết " + input.periodNo() + " ngày " + input.lessonDate() + ".");
        }

        checkTeacherSlotConflict(
                term.getId(), input.lessonDate(), dow, input.session(), input.periodNo(),
                input.actualTeacherId(), null, teacherName, "MAKEUP_SLOT_CONFLICT");

        if (effectiveRoomId != null) {
            checkRoomSlotConflict(
                    term.getId(), input.lessonDate(), dow, input.session(), input.periodNo(),
                    effectiveRoomId);
        }

        Integer nextPpct = jdbc.query("""
                SELECT COALESCE(MAX(ppct_lesson_no), 0) + 1
                FROM lesson_logs
                WHERE term_id = ? AND class_id = ? AND subject_id = ?
                  AND (lesson_date < ? OR (lesson_date = ? AND ((session = 'MORNING' AND ? = 'AFTERNOON') OR (session = ? AND period_no < ?))))
                """, rs -> rs.next() ? rs.getInt(1) : 1,
                term.getId(), schoolClass.getId(), normSubj,
                input.lessonDate(), input.lessonDate(), input.session(), input.session(), input.periodNo());
        String suggestedTitle = lookupSuggestedTitle(normSubj, schoolClass.getGradeLevel(), term.getTermNumber(), nextPpct);
        String reason = blankToNull(input.reason()) != null ? input.reason().trim() : "Dạy bù tiết học";

        Long createdId = Objects.requireNonNull(jdbc.queryForObject("""
                INSERT INTO lesson_logs (
                    term_id, class_id, week_id, lesson_date, day_of_week, session, period_no,
                    subject_id, kind, lesson_mode, scheduled_teacher_id, actual_teacher_id, room_id,
                    ppct_lesson_no, planned_title, substitute_reason, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'LESSON', 'MAKEUP', ?, ?, ?, ?, ?, ?, 'PENDING')
                RETURNING id
                """, Long.class,
                term.getId(), schoolClass.getId(), weekId, input.lessonDate(), dow, input.session(), input.periodNo(),
                normSubj, input.actualTeacherId(), input.actualTeacherId(), effectiveRoomId,
                nextPpct, suggestedTitle, reason));

        recordAudit(p, "LESSON_MAKEUP_CREATED", createdId.toString());
        return loadSingleEntryDto(createdId, p.getId());
    }

    @Transactional
    public WeekApprovalDto approveWeekApproval(ApproveWeekInput input, UserPrincipal p) {
        assertManager(p);
        if (input.classId() == null) {
            throw invalid("Vui lòng chọn lớp học cần duyệt khóa sổ đầu bài tuần.");
        }
        Long weekId = approveWeekInternal(input.classId(), input, p);
        return buildSingleWeekApprovalDto(weekId);
    }

    @Transactional
    public ClassWeekDto approveWeek(Long classId, ApproveWeekInput input, UserPrincipal p) {
        assertManager(p);
        Long weekId = approveWeekInternal(classId, input, p);
        return buildClassWeekDto(weekId, p);
    }

    private Long approveWeekInternal(Long classId, ApproveWeekInput input, UserPrincipal p) {
        ClassEntity schoolClass = required(classes.findById(classId));
        Term term = resolveTermForClass(input.termId(), schoolClass, input.weekStart());
        Long weekId = resolveAndEnsureClassWeekId(term, classId, input.weekNumber(), input.weekStart());

        Map<String, Object> weekRow = jdbc.queryForMap(
                "SELECT status, version, homeroom_note FROM lesson_log_weeks WHERE id = ? FOR UPDATE", weekId);
        String curStatus = (String) weekRow.get("status");
        if ("APPROVED".equals(curStatus)) {
            throw new AppException(HttpStatus.CONFLICT, "WEEK_ALREADY_APPROVED",
                    "Sổ đầu bài tuần này của lớp " + schoolClass.getName() + " đã được phê duyệt khóa trước đó.");
        }

        String reviewNotes = blankToNull(input.reviewNotes() != null ? input.reviewNotes() : input.note());
        String homeroomNote = input.homeroomNote() != null
                ? blankToNull(input.homeroomNote())
                : (String) weekRow.get("homeroom_note");

        jdbc.update("""
                UPDATE lesson_log_weeks
                SET status = 'APPROVED',
                    approved_by = ?,
                    approved_at = CURRENT_TIMESTAMP,
                    review_notes = ?,
                    homeroom_note = ?,
                    version = version + 1
                WHERE id = ?
                """, p.getId(), reviewNotes, homeroomNote, weekId);

        recordAudit(p, "LESSON_WEEK_APPROVED", weekId.toString());
        return weekId;
    }

    @Transactional
    public WeekApprovalDto unlockWeekApproval(UnlockWeekInput input, UserPrincipal p) {
        assertManager(p);
        ClassEntity schoolClass = required(classes.findById(input.classId()));
        Term term = resolveTermForClass(input.termId(), schoolClass, input.weekStart());
        Long weekId = resolveExistingOrTermWeekId(term, input.classId(), input.weekNumber(), input.weekStart());

        Map<String, Object> weekRow = jdbc.queryForMap(
                "SELECT status FROM lesson_log_weeks WHERE id = ? FOR UPDATE", weekId);
        if (!"APPROVED".equals(weekRow.get("status"))) {
            throw new AppException(HttpStatus.CONFLICT, "WEEK_NOT_LOCKED",
                    "Sổ đầu bài tuần này của lớp " + schoolClass.getName() + " đang ở trạng thái mở.");
        }

        String reason = blankToNull(input.reason()) != null
                ? input.reason().trim()
                : "Giáo vụ / Ban Giám hiệu mở khóa tuần sổ đầu bài";

        jdbc.update("""
                UPDATE lesson_log_weeks
                SET status = 'OPEN',
                    reopened_by = ?,
                    reopened_at = CURRENT_TIMESTAMP,
                    reopen_reason = ?,
                    version = version + 1
                WHERE id = ?
                """, p.getId(), reason, weekId);

        jdbc.update("""
                UPDATE lesson_log_unlock_requests
                SET status = 'APPROVED',
                    reviewer_id = ?,
                    review_notes = COALESCE(review_notes, ?),
                    reviewed_at = CURRENT_TIMESTAMP,
                    version = version + 1
                WHERE week_id = ? AND status = 'PENDING'
                """, p.getId(), reason, weekId);

        recordAudit(p, "LESSON_WEEK_UNLOCKED", weekId.toString());
        return buildSingleWeekApprovalDto(weekId);
    }

    @Transactional
    public UnlockRequestDto createUnlockRequest(CreateUnlockRequestInput input, UserPrincipal p) {
        assertStaffOrTeacher(p);
        Long effectiveEntryId = input.lessonLogId() != null ? input.lessonLogId() : input.entryId();
        Long targetWeekId = resolveUnlockRequestTargetWeekId(input, effectiveEntryId);

        WeekMetaRow week = loadWeekMeta(targetWeekId, true);
        if (!"APPROVED".equals(week.status())) {
            throw new AppException(HttpStatus.CONFLICT, "WEEK_NOT_LOCKED",
                    "Sổ đầu bài tuần này đang ở trạng thái mở, giáo viên có thể ghi chỉnh trực tiếp.");
        }

        if (effectiveEntryId != null) {
            LockedEntryContext entry = lockEntryForUpdate(effectiveEntryId);
            if (!entry.weekId().equals(week.id())) {
                throw invalid("Tiết học yêu cầu mở khóa không thuộc tuần sổ đầu bài đã chọn.");
            }
            if (!isManager(p)) {
                assertSlotTeacher(entry, p);
            }
        } else if (!isManager(p)) {
            Boolean teachesInWeek = jdbc.queryForObject("""
                    SELECT EXISTS (
                        SELECT 1 FROM lesson_logs
                        WHERE week_id = ? AND COALESCE(actual_teacher_id, scheduled_teacher_id) = ?
                    )
                    """, Boolean.class, week.id(), p.getId());
            if (!Boolean.TRUE.equals(teachesInWeek) && !isHomeroomTeacherOf(p, week.classId())) {
                throw forbidden("Bạn không có tiết giảng dạy trong tuần sổ đầu bài đã khóa này.");
            }
        }

        Boolean hasPending = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM lesson_log_unlock_requests
                    WHERE week_id = ? AND requester_id = ? AND status = 'PENDING'
                )
                """, Boolean.class, week.id(), p.getId());
        if (Boolean.TRUE.equals(hasPending)) {
            throw new AppException(HttpStatus.CONFLICT, "UNLOCK_REQUEST_ALREADY_PENDING",
                    "Bạn đã có một yêu cầu mở khóa đang chờ duyệt cho tuần sổ đầu bài này.");
        }

        Long reqId = Objects.requireNonNull(jdbc.queryForObject("""
                INSERT INTO lesson_log_unlock_requests (week_id, lesson_log_id, requester_id, reason, status)
                VALUES (?, ?, ?, ?, 'PENDING')
                RETURNING id
                """, Long.class, week.id(), effectiveEntryId, p.getId(), input.reason().trim()));

        recordAudit(p, "LESSON_UNLOCK_REQUESTED", reqId.toString());
        return loadSingleUnlockRequestDto(reqId);
    }

    public List<UnlockRequestDto> listUnlockRequests(String status, UserPrincipal p) {
        assertStaffOrTeacher(p);
        String normStatus = blankToNull(status);
        if (normStatus != null) {
            normStatus = normStatus.toUpperCase(Locale.ROOT);
            if (!Set.of("PENDING", "APPROVED", "REJECTED").contains(normStatus)) {
                throw invalid("Trạng thái lọc yêu cầu mở khóa không hợp lệ.");
            }
        }
        Long requesterFilter = isManager(p) ? null : p.getId();
        return queryUnlockRequests(null, null, null, requesterFilter, normStatus);
    }

    @Transactional
    public UnlockRequestDto resolveUnlockRequest(Long requestId, ResolveUnlockRequestInput input, UserPrincipal p) {
        assertManager(p);
        String decision = blankToNull(input.decision() != null ? input.decision() : input.status());
        if (decision == null || !Set.of("APPROVED", "REJECTED").contains(decision.toUpperCase(Locale.ROOT))) {
            throw invalid("Quyết định xử lý yêu cầu mở khóa phải là APPROVED hoặc REJECTED.");
        }
        decision = decision.toUpperCase(Locale.ROOT);

        Map<String, Object> reqRow = jdbc.query("""
                SELECT id, week_id, requester_id, reason, status
                FROM lesson_log_unlock_requests
                WHERE id = ? FOR UPDATE
                """, rs -> rs.next() ? Map.of(
                "id", rs.getLong(1),
                "weekId", rs.getLong(2),
                "requesterId", rs.getLong(3),
                "reason", rs.getString(4),
                "status", rs.getString(5)) : null, requestId);
        if (reqRow == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "UNLOCK_REQUEST_NOT_FOUND",
                    "Không tìm thấy yêu cầu mở khóa sổ đầu bài.");
        }
        if (!"PENDING".equals(reqRow.get("status"))) {
            throw new AppException(HttpStatus.CONFLICT, "UNLOCK_REQUEST_ALREADY_RESOLVED",
                    "Yêu cầu mở khóa này đã được xử lý trước đó.");
        }

        Long weekId = (Long) reqRow.get("weekId");
        loadWeekMeta(weekId, true);
        String reviewNotes = blankToNull(input.reviewNote() != null ? input.reviewNote() : input.reviewNotes());

        jdbc.update("""
                UPDATE lesson_log_unlock_requests
                SET status = ?,
                    reviewer_id = ?,
                    review_notes = ?,
                    reviewed_at = CURRENT_TIMESTAMP,
                    version = version + 1
                WHERE id = ?
                """, decision, p.getId(), reviewNotes, requestId);

        if ("APPROVED".equals(decision)) {
            String reopenReason = reviewNotes != null ? reviewNotes : (String) reqRow.get("reason");
            jdbc.update("""
                    UPDATE lesson_log_weeks
                    SET status = 'OPEN',
                        reopened_by = ?,
                        reopened_at = CURRENT_TIMESTAMP,
                        reopen_reason = ?,
                        version = version + 1
                    WHERE id = ?
                    """, p.getId(), reopenReason, weekId);

            jdbc.update("""
                    UPDATE lesson_log_unlock_requests
                    SET status = 'APPROVED',
                        reviewer_id = ?,
                        review_notes = COALESCE(review_notes, 'Tuần sổ đầu bài đã được mở khóa'),
                        reviewed_at = CURRENT_TIMESTAMP,
                        version = version + 1
                    WHERE week_id = ? AND status = 'PENDING' AND id <> ?
                    """, p.getId(), weekId, requestId);
        }

        audit.recordChange(p.getId().toString(), "USER", "LESSON_UNLOCK_" + decision, "LESSON_LOG",
                requestId.toString(),
                Map.of("status", "PENDING", "weekId", weekId),
                Map.of("status", decision, "weekId", weekId, "reviewNotes", Objects.toString(reviewNotes, "")));

        return loadSingleUnlockRequestDto(requestId);
    }

    // =========================================================================
    // A.8. Thống kê Sổ đầu bài toàn trường theo Giáo viên & Lớp
    // =========================================================================

    @Transactional
    public LessonLogStatisticsDto getStatistics(
            Long termId,
            Integer weekNumber,
            LocalDate fromDate,
            LocalDate toDate,
            Long classId,
            Long teacherId,
            UserPrincipal p) {
        assertManager(p);
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw invalid("Từ ngày không được lớn hơn đến ngày.");
        }

        Term term = fromDate != null
                ? resolveTermForDate(termId, null, fromDate)
                : (termId != null ? required(terms.findById(termId)) : terms.findByIsCurrentTrue().orElse(null));
        Long effTermId = term != null ? term.getId() : null;

        LocalDate effFrom = fromDate;
        LocalDate effTo = toDate;
        TermWeek targetWeek = null;

        if (term != null && weekNumber != null) {
            targetWeek = resolveTermWeekByNumber(term, weekNumber);
            ensureSchoolWeekGenerated(term, targetWeek);
            if (effFrom == null && effTo == null) {
                effFrom = targetWeek.startDate();
                effTo = targetWeek.endDate();
            }
        } else if (term != null && fromDate != null) {
            LocalDate endBound = toDate != null ? toDate : fromDate;
            List<TermWeek> covered = resolveTermWeeksInRange(term, fromDate, endBound);
            for (TermWeek tw : covered) {
                ensureSchoolWeekGenerated(term, tw);
            }
            if (!covered.isEmpty()) {
                targetWeek = covered.getFirst();
            }
        } else if (term != null) {
            targetWeek = resolveDefaultCurrentTermWeek(term);
        }

        int effWeekNumber = weekNumber != null ? weekNumber : (targetWeek != null ? targetWeek.weekNumber() : 1);
        LocalDate weekStartDate = effFrom != null ? effFrom : (targetWeek != null ? targetWeek.startDate() : null);
        LocalDate weekEndDate = effTo != null ? effTo : (targetWeek != null ? targetWeek.endDate() : null);

        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("termId", effTermId)
                .addValue("fromDate", effFrom)
                .addValue("toDate", effTo)
                .addValue("classId", classId)
                .addValue("teacherId", teacherId);

        String filterWhere = """
                WHERE (CAST(:termId AS BIGINT) IS NULL OR l.term_id = :termId)
                  AND (CAST(:fromDate AS DATE) IS NULL OR l.lesson_date >= :fromDate)
                  AND (CAST(:toDate AS DATE) IS NULL OR l.lesson_date <= :toDate)
                  AND (CAST(:classId AS BIGINT) IS NULL OR l.class_id = :classId)
                  AND (CAST(:teacherId AS BIGINT) IS NULL OR COALESCE(l.actual_teacher_id, l.scheduled_teacher_id) = :teacherId)
                """;

        Map<String, Object> totals = namedJdbc.queryForMap("""
                SELECT COUNT(*) AS total_lessons,
                       COUNT(*) FILTER (WHERE l.status = 'SIGNED') AS signed_cnt,
                       COUNT(*) FILTER (WHERE l.status = 'RECORDED') AS recorded_cnt,
                       COUNT(*) FILTER (WHERE l.status = 'PENDING') AS pending_cnt,
                       COUNT(*) FILTER (WHERE l.lesson_mode = 'SUBSTITUTE') AS sub_cnt,
                       COUNT(*) FILTER (WHERE l.lesson_mode = 'MAKEUP') AS makeup_cnt,
                       COUNT(*) FILTER (WHERE l.rating = 'A') AS rate_a,
                       COUNT(*) FILTER (WHERE l.rating = 'B') AS rate_b,
                       COUNT(*) FILTER (WHERE l.rating = 'C') AS rate_c,
                       COUNT(*) FILTER (WHERE l.rating = 'D') AS rate_d
                FROM lesson_logs l
                """ + filterWhere, params);

        int totalLessons = ((Number) totals.get("total_lessons")).intValue();
        int signedCnt = ((Number) totals.get("signed_cnt")).intValue();
        int recordedCnt = ((Number) totals.get("recorded_cnt")).intValue();
        int pendingCnt = ((Number) totals.get("pending_cnt")).intValue();
        int subCnt = ((Number) totals.get("sub_cnt")).intValue();
        int makeupCnt = ((Number) totals.get("makeup_cnt")).intValue();
        int rateA = ((Number) totals.get("rate_a")).intValue();
        int rateB = ((Number) totals.get("rate_b")).intValue();
        int rateC = ((Number) totals.get("rate_c")).intValue();
        int rateD = ((Number) totals.get("rate_d")).intValue();

        Map<String, Object> weekTotals = namedJdbc.queryForMap("""
                SELECT COUNT(*) FILTER (WHERE w.status = 'APPROVED') AS approved_weeks,
                       COUNT(*) FILTER (WHERE w.status = 'OPEN') AS open_weeks
                FROM lesson_log_weeks w
                WHERE (CAST(:termId AS BIGINT) IS NULL OR w.term_id = :termId)
                  AND (CAST(:classId AS BIGINT) IS NULL OR w.class_id = :classId)
                  AND (CAST(:fromDate AS DATE) IS NULL OR w.week_end >= :fromDate)
                  AND (CAST(:toDate AS DATE) IS NULL OR w.week_start <= :toDate)
                """, params);
        int approvedWeeks = ((Number) weekTotals.get("approved_weeks")).intValue();
        int openWeeks = ((Number) weekTotals.get("open_weeks")).intValue();

        Integer pendingUnlocks = namedJdbc.queryForObject("""
                SELECT COUNT(*)
                FROM lesson_log_unlock_requests r
                JOIN lesson_log_weeks w ON w.id = r.week_id
                WHERE r.status = 'PENDING'
                  AND (CAST(:termId AS BIGINT) IS NULL OR w.term_id = :termId)
                  AND (CAST(:classId AS BIGINT) IS NULL OR w.class_id = :classId)
                """, params, Integer.class);

        List<TeacherLessonStatDto> byTeacher = namedJdbc.query("""
                SELECT u.id,
                       u.code,
                       u.full_name,
                       COALESCE(
                           (SELECT d.name FROM staff_profiles sp JOIN departments d ON d.id = sp.department_id WHERE sp.user_id = u.id LIMIT 1),
                           (SELECT d.name FROM department_members dm JOIN departments d ON d.id = dm.department_id
                            WHERE dm.user_id = u.id AND d.is_active = TRUE
                            ORDER BY (d.type = 'ACADEMIC') DESC, dm.department_id LIMIT 1)
                       ) AS department_name,
                       COUNT(*) AS total_lessons,
                       COUNT(*) FILTER (WHERE l.status = 'SIGNED') AS signed_cnt,
                       COUNT(*) FILTER (WHERE l.status = 'RECORDED') AS recorded_cnt,
                       COUNT(*) FILTER (WHERE l.status = 'PENDING') AS pending_cnt,
                       COUNT(*) FILTER (WHERE l.lesson_mode = 'SUBSTITUTE') AS sub_cnt,
                       COUNT(*) FILTER (WHERE l.lesson_mode = 'MAKEUP') AS makeup_cnt,
                       COUNT(*) FILTER (WHERE l.rating = 'A') AS rate_a,
                       COUNT(*) FILTER (WHERE l.rating = 'B') AS rate_b,
                       COUNT(*) FILTER (WHERE l.rating = 'C') AS rate_c,
                       COUNT(*) FILTER (WHERE l.rating = 'D') AS rate_d
                FROM lesson_logs l
                JOIN users u ON u.id = COALESCE(l.actual_teacher_id, l.scheduled_teacher_id)
                """ + filterWhere + """
                GROUP BY u.id, u.code, u.full_name
                ORDER BY pending_cnt DESC, u.full_name ASC
                """, params, (rs, i) -> {
            int tot = rs.getInt(5);
            int sgn = rs.getInt(6);
            int rec = rs.getInt(7);
            int pnd = rs.getInt(8);
            int sub = rs.getInt(9);
            int mkp = rs.getInt(10);
            return new TeacherLessonStatDto(
                    rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4),
                    tot, sgn, rec, pnd, sub, mkp,
                    tot, sgn, rec, pnd, sub, mkp,
                    rs.getInt(11), rs.getInt(12), rs.getInt(13), rs.getInt(14),
                    percent(sgn, tot));
        });

        List<ClassLessonStatDto> byClass = namedJdbc.query("""
                SELECT c.id,
                       c.name,
                       c.grade_level,
                       COALESCE(ht.full_name, 'Chưa phân công') AS hr_name,
                       COUNT(l.id) AS total_lessons,
                       COUNT(l.id) FILTER (WHERE l.status = 'SIGNED') AS signed_cnt,
                       COUNT(l.id) FILTER (WHERE l.status = 'RECORDED') AS recorded_cnt,
                       COUNT(l.id) FILTER (WHERE l.status = 'PENDING') AS pending_cnt,
                       COUNT(l.id) FILTER (WHERE l.lesson_mode = 'SUBSTITUTE') AS sub_cnt,
                       COUNT(l.id) FILTER (WHERE l.lesson_mode = 'MAKEUP') AS makeup_cnt,
                       (SELECT COUNT(*) FROM lesson_log_weeks w
                        WHERE w.class_id = c.id
                          AND (CAST(:termId AS BIGINT) IS NULL OR w.term_id = :termId)
                          AND w.status = 'APPROVED') AS approved_weeks,
                       (SELECT COUNT(*) FROM lesson_log_weeks w
                        WHERE w.class_id = c.id
                          AND (CAST(:termId AS BIGINT) IS NULL OR w.term_id = :termId)) AS total_weeks,
                       COUNT(l.id) FILTER (WHERE l.rating = 'A') AS rate_a,
                       COUNT(l.id) FILTER (WHERE l.rating = 'B') AS rate_b,
                       COUNT(l.id) FILTER (WHERE l.rating = 'C') AS rate_c,
                       COUNT(l.id) FILTER (WHERE l.rating = 'D') AS rate_d,
                       COALESCE(SUM(l.absent_count), 0) AS total_abs,
                       COALESCE(
                           (SELECT CASE
                                       WHEN w2.status = 'APPROVED' AND EXISTS (
                                           SELECT 1 FROM lesson_log_unlock_requests r2
                                           WHERE r2.week_id = w2.id AND r2.status = 'PENDING'
                                       ) THEN 'UNLOCK_REQUESTED'
                                       ELSE w2.status
                                   END
                            FROM lesson_log_weeks w2
                            WHERE w2.class_id = c.id
                              AND (CAST(:termId AS BIGINT) IS NULL OR w2.term_id = :termId)
                              AND (CAST(:fromDate AS DATE) IS NULL OR w2.week_end >= :fromDate)
                              AND (CAST(:toDate AS DATE) IS NULL OR w2.week_start <= :toDate)
                            ORDER BY w2.week_number DESC LIMIT 1),
                           'OPEN'
                       ) AS eff_week_status
                FROM classes c
                LEFT JOIN users ht ON ht.id = c.homeroom_teacher_id
                LEFT JOIN lesson_logs l ON l.class_id = c.id
                    AND (CAST(:termId AS BIGINT) IS NULL OR l.term_id = :termId)
                    AND (CAST(:fromDate AS DATE) IS NULL OR l.lesson_date >= :fromDate)
                    AND (CAST(:toDate AS DATE) IS NULL OR l.lesson_date <= :toDate)
                    AND (CAST(:teacherId AS BIGINT) IS NULL OR COALESCE(l.actual_teacher_id, l.scheduled_teacher_id) = :teacherId)
                WHERE (CAST(:termId AS BIGINT) IS NULL OR c.academic_year_id = (SELECT academic_year_id FROM terms WHERE id = :termId))
                  AND (CAST(:classId AS BIGINT) IS NULL OR c.id = :classId)
                GROUP BY c.id, c.name, c.grade_level, ht.full_name
                HAVING COUNT(l.id) > 0 OR CAST(:classId AS BIGINT) IS NOT NULL
                ORDER BY c.grade_level ASC, c.name ASC
                """, params, (rs, i) -> {
            int tot = rs.getInt(5);
            int sgn = rs.getInt(6);
            int rec = rs.getInt(7);
            int pnd = rs.getInt(8);
            int sub = rs.getInt(9);
            int mkp = rs.getInt(10);
            String wStatus = rs.getString(18);
            return new ClassLessonStatDto(
                    rs.getLong(1), rs.getString(2), rs.getInt(3), rs.getInt(3), rs.getString(4),
                    tot, sgn, rec, pnd, sub, mkp, wStatus, weekStatusLabel(wStatus),
                    tot, sgn, rec, pnd, rs.getInt(11), rs.getInt(12),
                    rs.getInt(13), rs.getInt(14), rs.getInt(15), rs.getInt(16),
                    rs.getInt(17), percent(sgn, tot));
        });

        List<WeekApprovalDto> weekApprovals = loadWeekApprovals(effTermId, weekStartDate, weekEndDate, classId);
        List<UnlockRequestDto> unlockRequests = queryUnlockRequests(null, effTermId, classId, null, null);
        int approvedClassCount = (int) weekApprovals.stream()
                .filter(w -> "APPROVED".equals(w.status()) || "UNLOCK_REQUESTED".equals(w.status()))
                .count();
        int totalClassCount = weekApprovals.isEmpty() ? byClass.size() : weekApprovals.size();

        return new LessonLogStatisticsDto(
                effTermId,
                term != null ? term.getName() : null,
                effWeekNumber,
                weekStartDate,
                weekEndDate,
                effFrom,
                effTo,
                totalLessons,
                signedCnt,
                recordedCnt,
                pendingCnt,
                subCnt,
                makeupCnt,
                approvedClassCount,
                totalClassCount,
                totalLessons,
                signedCnt,
                recordedCnt,
                pendingCnt,
                percent(signedCnt, totalLessons),
                subCnt,
                makeupCnt,
                approvedWeeks,
                openWeeks,
                pendingUnlocks == null ? 0 : pendingUnlocks,
                rateA, rateB, rateC, rateD,
                byTeacher,
                byClass,
                weekApprovals,
                unlockRequests);
    }

    // =========================================================================
    // Condition 1: Period Absence vs Session Attendance Sync
    // =========================================================================

    private void syncSessionAttendanceFromLessonLogs(Long classId, LocalDate lessonDate, String session) {
        Integer recordedPeriodCount = jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM lesson_logs
                WHERE class_id = ?
                  AND lesson_date = ?
                  AND session = ?
                  AND status IN ('RECORDED', 'SIGNED')
                """, Integer.class, classId, lessonDate, session);
        if (recordedPeriodCount == null || recordedPeriodCount == 0) {
            return;
        }

        Map<String, Object> existingSession = jdbc.query("""
                SELECT id, is_locked
                FROM attendance_sessions
                WHERE class_id = ? AND session_date = ? AND session_type = ?
                FOR UPDATE
                """, rs -> rs.next() ? Map.of("id", rs.getLong(1), "locked", rs.getBoolean(2)) : null,
                classId, lessonDate, session);
        if (existingSession != null && Boolean.TRUE.equals(existingSession.get("locked"))) {
            return;
        }

        List<FullSessionAbsence> fullSessionAbsences = jdbc.query("""
                SELECT a.student_id,
                       CASE WHEN bool_or(a.absence_status = 'UNEXCUSED_ABSENCE')
                            THEN 'UNEXCUSED_ABSENCE'
                            ELSE 'EXCUSED_ABSENCE' END AS session_status,
                       STRING_AGG(DISTINCT NULLIF(TRIM(a.reason), ''), '; ') AS combined_reason
                FROM lesson_log_absences a
                JOIN lesson_logs l ON l.id = a.lesson_log_id
                WHERE l.class_id = ?
                  AND l.lesson_date = ?
                  AND l.session = ?
                  AND l.status IN ('RECORDED', 'SIGNED')
                  AND a.absence_status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE')
                GROUP BY a.student_id
                HAVING COUNT(DISTINCT l.id) = ?
                """,
                (rs, i) -> new FullSessionAbsence(rs.getLong(1), rs.getString(2), rs.getString(3)),
                classId, lessonDate, session, recordedPeriodCount);

        if (existingSession == null && fullSessionAbsences.isEmpty()) {
            return;
        }

        Long sessionId;
        if (existingSession == null) {
            jdbc.update("""
                    INSERT INTO attendance_sessions (class_id, session_date, session_type, is_locked, version)
                    VALUES (?, ?, ?, FALSE, 0)
                    ON CONFLICT (class_id, session_date, session_type) DO NOTHING
                    """, classId, lessonDate, session);
            Map<String, Object> lockedSession = jdbc.queryForMap("""
                    SELECT id, is_locked
                    FROM attendance_sessions
                    WHERE class_id = ? AND session_date = ? AND session_type = ?
                    FOR UPDATE
                    """, classId, lessonDate, session);
            if (Boolean.TRUE.equals(lockedSession.get("is_locked"))) {
                return;
            }
            sessionId = ((Number) lockedSession.get("id")).longValue();
        } else {
            sessionId = (Long) existingSession.get("id");
        }

        boolean changed = false;
        Set<Long> fullAbsentStudentIds = new HashSet<>();
        for (FullSessionAbsence item : fullSessionAbsences) {
            fullAbsentStudentIds.add(item.studentId());
            String syncReason = blankToNull(item.reason()) != null
                    ? limitStr(item.reason().trim(), 2000)
                    : "Đồng bộ từ Sổ đầu bài điện tử";

            Map<String, Object> existingRec = jdbc.query("""
                    SELECT ar.id,
                           EXISTS (
                               SELECT 1 FROM lesson_log_synced_session_absences ssa
                               WHERE ssa.session_id = ar.session_id AND ssa.student_id = ar.student_id
                           ) AS synced_by_log
                    FROM attendance_records ar
                    WHERE ar.session_id = ? AND ar.student_id = ?
                    FOR UPDATE
                    """, rs -> rs.next() ? Map.of("id", rs.getLong(1), "synced", rs.getBoolean(2)) : null,
                    sessionId, item.studentId());

            if (existingRec == null) {
                jdbc.update("""
                        INSERT INTO attendance_records (session_id, student_id, status, reason, version)
                        VALUES (?, ?, ?, ?, 0)
                        """, sessionId, item.studentId(), item.status(), syncReason);
                jdbc.update("""
                        INSERT INTO lesson_log_synced_session_absences (session_id, student_id)
                        VALUES (?, ?)
                        ON CONFLICT (session_id, student_id) DO NOTHING
                        """, sessionId, item.studentId());
                changed = true;
            } else if (Boolean.TRUE.equals(existingRec.get("synced"))) {
                jdbc.update("""
                        UPDATE attendance_records
                        SET status = ?, reason = ?, version = version + 1
                        WHERE id = ?
                        """, item.status(), syncReason, (Long) existingRec.get("id"));
                changed = true;
            }
        }

        List<Long> syncedIds = jdbc.queryForList("""
                SELECT student_id
                FROM lesson_log_synced_session_absences
                WHERE session_id = ?
                """, Long.class, sessionId);
        for (Long sid : syncedIds) {
            if (!fullAbsentStudentIds.contains(sid)) {
                jdbc.update("DELETE FROM attendance_records WHERE session_id = ? AND student_id = ?", sessionId, sid);
                jdbc.update("DELETE FROM lesson_log_synced_session_absences WHERE session_id = ? AND student_id = ?", sessionId, sid);
                changed = true;
            }
        }

        if (changed) {
            jdbc.update("""
                    UPDATE attendance_sessions
                    SET updated_at = CURRENT_TIMESTAMP, version = version + 1
                    WHERE id = ?
                    """, sessionId);
        }
    }

    // =========================================================================
    // Internal Generation, Conflict, Resolution & Query Helpers
    // =========================================================================

    private Term resolveTerm(Long explicitTermId) {
        if (explicitTermId != null) {
            return required(terms.findById(explicitTermId));
        }
        return terms.findByIsCurrentTrue()
                .orElseGet(() -> {
                    List<Long> ids = jdbc.queryForList("SELECT id FROM terms ORDER BY start_date DESC, id DESC LIMIT 1", Long.class);
                    if (ids.isEmpty()) {
                        throw new AppException(HttpStatus.NOT_FOUND, "TERM_NOT_FOUND",
                                "Hệ thống chưa cấu hình học kỳ.");
                    }
                    return required(terms.findById(ids.getFirst()));
                });
    }

    private Term resolveTermForClass(Long explicitTermId, ClassEntity schoolClass, LocalDate dateHint) {
        if (explicitTermId != null) {
            Term term = required(terms.findById(explicitTermId));
            if (!schoolClass.getAcademicYear().getId().equals(term.getAcademicYear().getId())) {
                throw invalid("Lớp và học kỳ không thuộc cùng năm học.");
            }
            return term;
        }
        return resolveTermForDate(null, schoolClass, dateHint != null ? dateHint : LocalDate.now(VN_ZONE));
    }

    private Term resolveTermForDate(Long explicitTermId, ClassEntity schoolClass, LocalDate date) {
        if (explicitTermId != null) {
            return required(terms.findById(explicitTermId));
        }
        if (schoolClass != null) {
            Long yearId = schoolClass.getAcademicYear().getId();
            List<Term> yearTerms = terms.findByAcademicYearIdOrderByTermNumberAsc(yearId);
            if (yearTerms.isEmpty()) {
                throw new AppException(HttpStatus.NOT_FOUND, "TERM_NOT_FOUND", "Năm học của lớp chưa cấu hình học kỳ.");
            }
            for (Term t : yearTerms) {
                if (!date.isBefore(t.getStartDate()) && !date.isAfter(t.getEndDate())) {
                    return t;
                }
            }
            return yearTerms.stream().filter(Term::isCurrent).findFirst().orElse(yearTerms.getFirst());
        }

        List<Long> matchedIds = jdbc.queryForList("""
                SELECT id FROM terms
                WHERE ? BETWEEN start_date AND end_date
                ORDER BY is_current DESC, id DESC
                LIMIT 1
                """, Long.class, date);
        if (!matchedIds.isEmpty()) {
            return required(terms.findById(matchedIds.getFirst()));
        }
        return resolveTerm(null);
    }

    private TermWeek resolveTermWeekForDate(Term term, LocalDate date) {
        for (TermWeek tw : computeTermWeeks(term)) {
            LocalDate sundayCap = tw.rawMonday().plusDays(6).isAfter(term.getEndDate())
                    ? term.getEndDate()
                    : tw.rawMonday().plusDays(6);
            if (!date.isBefore(tw.startDate()) && !date.isAfter(sundayCap)) {
                return tw;
            }
        }
        return null;
    }

    private List<TermWeek> resolveTermWeeksInRange(Term term, LocalDate fromDate, LocalDate toDate) {
        List<TermWeek> matched = new ArrayList<>();
        for (TermWeek tw : computeTermWeeks(term)) {
            if (!tw.endDate().isBefore(fromDate) && !tw.startDate().isAfter(toDate)) {
                matched.add(tw);
            }
        }
        return matched;
    }

    private TermWeek resolveTermWeekByNumber(Term term, int weekNumber) {
        for (TermWeek tw : computeTermWeeks(term)) {
            if (tw.weekNumber() == weekNumber) {
                return tw;
            }
        }
        throw invalid("Tuần học số " + weekNumber + " không nằm trong khoảng ngày của học kỳ.");
    }

    private TermWeek resolveDefaultCurrentTermWeek(Term term) {
        List<TermWeek> weeks = computeTermWeeks(term);
        if (weeks.isEmpty()) {
            throw invalid("Học kỳ chưa có ngày học hợp lệ.");
        }
        LocalDate today = LocalDate.now(VN_ZONE);
        TermWeek exact = resolveTermWeekForDate(term, today);
        if (exact != null) {
            return exact;
        }
        return today.isBefore(term.getStartDate()) ? weeks.getFirst() : weeks.getLast();
    }

    private Long resolveAndEnsureClassWeekId(Term term, Long classId, Integer weekNumber, LocalDate anchorDate) {
        if (anchorDate != null) {
            TermWeek tw = resolveTermWeekForDate(term, anchorDate);
            if (tw == null) {
                throw invalid("Ngày đã chọn không thuộc học kỳ của lớp.");
            }
            return ensureClassWeekGenerated(term, classId, tw);
        }
        if (weekNumber != null) {
            Long existingId = jdbc.query("""
                    SELECT id FROM lesson_log_weeks
                    WHERE class_id = ? AND term_id = ? AND week_number = ?
                    LIMIT 1
                    """, rs -> rs.next() ? rs.getLong(1) : null, classId, term.getId(), weekNumber);
            if (existingId != null) {
                Map<String, Object> row = jdbc.queryForMap(
                        "SELECT week_start, week_end FROM lesson_log_weeks WHERE id = ?", existingId);
                LocalDate ws = ((java.sql.Date) row.get("week_start")).toLocalDate();
                LocalDate we = ((java.sql.Date) row.get("week_end")).toLocalDate();
                LocalDate rawMon = ws.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                generateSlotsFromPublishedTimetable(term, classId, rawMon, ws, we);
                return existingId;
            }
            TermWeek tw = resolveTermWeekByNumber(term, weekNumber);
            return ensureClassWeekGenerated(term, classId, tw);
        }
        TermWeek tw = resolveDefaultCurrentTermWeek(term);
        return ensureClassWeekGenerated(term, classId, tw);
    }

    private Long resolveExistingOrTermWeekId(Term term, Long classId, Integer weekNumber, LocalDate anchorDate) {
        if (anchorDate != null) {
            Long byDate = jdbc.query("""
                    SELECT id FROM lesson_log_weeks
                    WHERE class_id = ? AND term_id = ? AND ? BETWEEN week_start AND week_end
                    LIMIT 1
                    """, rs -> rs.next() ? rs.getLong(1) : null, classId, term.getId(), anchorDate);
            if (byDate != null) {
                return byDate;
            }
            TermWeek tw = resolveTermWeekForDate(term, anchorDate);
            if (tw != null) {
                return ensureClassWeekGenerated(term, classId, tw);
            }
            throw new AppException(HttpStatus.NOT_FOUND, "LESSON_WEEK_NOT_FOUND", "Không tìm thấy tuần sổ đầu bài.");
        }
        return resolveAndEnsureClassWeekId(term, classId, weekNumber, null);
    }

    private Long resolveUnlockRequestTargetWeekId(CreateUnlockRequestInput input, Long effectiveEntryId) {
        if (input.weekId() != null) {
            return input.weekId();
        }
        if (effectiveEntryId != null) {
            Long weekId = jdbc.query(
                    "SELECT week_id FROM lesson_logs WHERE id = ?",
                    rs -> rs.next() ? rs.getLong(1) : null, effectiveEntryId);
            if (weekId == null) {
                throw new AppException(HttpStatus.NOT_FOUND, "LESSON_LOG_NOT_FOUND",
                        "Không tìm thấy tiết học trong sổ đầu bài.");
            }
            return weekId;
        }
        if (input.classId() != null && input.weekNumber() != null) {
            ClassEntity schoolClass = required(classes.findById(input.classId()));
            Term term = resolveTermForClass(input.termId(), schoolClass, null);
            Long weekId = jdbc.query("""
                    SELECT id FROM lesson_log_weeks
                    WHERE class_id = ? AND term_id = ? AND week_number = ?
                    LIMIT 1
                    """, rs -> rs.next() ? rs.getLong(1) : null, input.classId(), term.getId(), input.weekNumber());
            if (weekId != null) {
                return weekId;
            }
            TermWeek tw = resolveTermWeekByNumber(term, input.weekNumber());
            Long byRange = jdbc.query("""
                    SELECT id FROM lesson_log_weeks
                    WHERE class_id = ? AND term_id = ? AND week_start <= ? AND week_end >= ?
                    LIMIT 1
                    """, rs -> rs.next() ? rs.getLong(1) : null, input.classId(), term.getId(), tw.endDate(), tw.startDate());
            if (byRange != null) {
                return byRange;
            }
            throw new AppException(HttpStatus.NOT_FOUND, "LESSON_WEEK_NOT_FOUND",
                    "Không tìm thấy tuần sổ đầu bài đã khóa cho lớp này.");
        }
        throw invalid("Vui lòng chọn tuần sổ đầu bài hoặc tiết học cần yêu cầu mở khóa.");
    }

    private void ensureSchoolWeekGenerated(Term term, TermWeek tw) {
        List<Long> classIds = jdbc.queryForList(
                "SELECT id FROM classes WHERE academic_year_id = ? ORDER BY id",
                Long.class, term.getAcademicYear().getId());
        for (Long cid : classIds) {
            ensureWeekRowOnly(term, cid, tw);
        }
        generateSlotsFromPublishedTimetable(term, null, tw.rawMonday(), tw.startDate(), tw.endDate());
    }

    private Long ensureClassWeekGenerated(Term term, Long classId, TermWeek tw) {
        Long weekId = ensureWeekRowOnly(term, classId, tw);
        Map<String, Object> row = jdbc.queryForMap(
                "SELECT week_start, week_end FROM lesson_log_weeks WHERE id = ?", weekId);
        LocalDate ws = ((java.sql.Date) row.get("week_start")).toLocalDate();
        LocalDate we = ((java.sql.Date) row.get("week_end")).toLocalDate();
        generateSlotsFromPublishedTimetable(term, classId, tw.rawMonday(), ws, we);
        return weekId;
    }

    private Long ensureWeekRowOnly(Term term, Long classId, TermWeek tw) {
        Long existing = jdbc.query("""
                SELECT id FROM lesson_log_weeks
                WHERE class_id = ? AND term_id = ?
                  AND (week_start = ? OR (week_start <= ? AND week_end >= ?))
                ORDER BY week_start ASC
                LIMIT 1
                """, rs -> rs.next() ? rs.getLong(1) : null,
                classId, term.getId(), tw.startDate(), tw.endDate(), tw.startDate());
        if (existing != null) {
            return existing;
        }

        Set<Integer> usedWeekNos = new HashSet<>(jdbc.queryForList(
                "SELECT week_number FROM lesson_log_weeks WHERE class_id = ? AND term_id = ?",
                Integer.class, classId, term.getId()));
        int chosenWeekNo = tw.weekNumber();
        if (usedWeekNos.contains(chosenWeekNo)) {
            chosenWeekNo = -1;
            for (int w = 1; w <= 45; w++) {
                if (!usedWeekNos.contains(w)) {
                    chosenWeekNo = w;
                    break;
                }
            }
            if (chosenWeekNo < 0) {
                throw new AppException(HttpStatus.CONFLICT, "WEEK_LIMIT_REACHED",
                        "Đã vượt quá giới hạn 45 tuần sổ đầu bài trong một học kỳ.");
            }
        }

        jdbc.update("""
                INSERT INTO lesson_log_weeks (class_id, term_id, week_number, week_start, week_end, status)
                VALUES (?, ?, ?, ?, ?, 'OPEN')
                ON CONFLICT DO NOTHING
                """, classId, term.getId(), chosenWeekNo, tw.startDate(), tw.endDate());

        return Objects.requireNonNull(jdbc.queryForObject("""
                SELECT id FROM lesson_log_weeks
                WHERE class_id = ? AND term_id = ?
                  AND (week_start = ? OR (week_start <= ? AND week_end >= ?))
                ORDER BY week_start ASC
                LIMIT 1
                """, Long.class, classId, term.getId(), tw.startDate(), tw.endDate(), tw.startDate()));
    }

    private void generateSlotsFromPublishedTimetable(
            Term term, Long classFilter, LocalDate rawMonday, LocalDate weekStart, LocalDate weekEnd) {
        Long publishedVerId = jdbc.query("""
                SELECT id FROM timetable_versions
                WHERE term_id = ? AND status = 'PUBLISHED'
                ORDER BY id DESC LIMIT 1
                """, rs -> rs.next() ? rs.getLong(1) : null, term.getId());
        if (publishedVerId == null) {
            return;
        }

        namedJdbc.update("""
                WITH slot_seq AS (
                    SELECT te.id AS entry_id,
                           te.class_id,
                           c.grade_level,
                           c.homeroom_teacher_id,
                           c.room_id AS default_room_id,
                           te.day_of_week,
                           te.session,
                           te.period_no,
                           te.subject_id,
                           te.teacher_id,
                           te.room_id,
                           te.kind,
                           w.id AS week_id,
                           w.week_number,
                           (CAST(:rawMonday AS DATE) + (te.day_of_week - 1)) AS lesson_date,
                           ROW_NUMBER() OVER (
                               PARTITION BY te.class_id, te.subject_id, te.kind
                               ORDER BY te.day_of_week ASC, (te.session = 'MORNING') DESC, te.period_no ASC
                           ) AS seq_in_week,
                           COUNT(*) OVER (
                               PARTITION BY te.class_id, te.subject_id, te.kind
                           ) AS slots_per_week
                    FROM timetable_entries te
                    JOIN classes c ON c.id = te.class_id
                    JOIN lesson_log_weeks w ON w.class_id = te.class_id
                        AND w.term_id = :termId
                        AND w.week_start <= :weekEnd
                        AND w.week_end >= :weekStart
                    WHERE te.version_id = :versionId
                      AND (CAST(:classId AS BIGINT) IS NULL OR te.class_id = :classId)
                      AND (CAST(:rawMonday AS DATE) + (te.day_of_week - 1)) BETWEEN :weekStart AND :weekEnd
                ),
                max_curr AS (
                    SELECT subject_id, grade, MAX(lesson_no) AS max_no
                    FROM curriculum_lessons
                    WHERE term_number = :termNumber
                    GROUP BY subject_id, grade
                )
                INSERT INTO lesson_logs (
                    term_id, class_id, week_id, lesson_date, day_of_week, session, period_no,
                    timetable_entry_id, subject_id, kind, lesson_mode,
                    scheduled_teacher_id, actual_teacher_id, room_id,
                    ppct_lesson_no, planned_title, substitute_reason, status
                )
                SELECT :termId,
                       ss.class_id,
                       ss.week_id,
                       ss.lesson_date,
                       ss.day_of_week,
                       ss.session,
                       ss.period_no,
                       ss.entry_id,
                       ss.subject_id,
                       ss.kind,
                       CASE WHEN sub.id IS NOT NULL THEN 'SUBSTITUTE' ELSE 'REGULAR' END,
                       COALESCE(ss.teacher_id, ss.homeroom_teacher_id),
                       COALESCE(sub.substitute_teacher_id, ss.teacher_id, ss.homeroom_teacher_id),
                       COALESCE(ss.room_id, ss.default_room_id),
                       CASE WHEN ss.kind = 'LESSON' THEN cl.lesson_no ELSE NULL END,
                       CASE WHEN ss.kind = 'SALUTE'
                                THEN 'HĐTN - Sinh hoạt dưới cờ tuần ' || ss.week_number || ': Chủ điểm thanh niên học đường'
                            WHEN ss.kind = 'HOMEROOM'
                                THEN 'HĐTN - Sinh hoạt lớp tuần ' || ss.week_number || ': Sơ kết thi đua & phương hướng tuần tới'
                            ELSE cl.lesson_title END,
                       CASE WHEN sub.id IS NOT NULL
                                THEN COALESCE(sub.note, 'Phân công dạy thay theo đơn nghỉ phép đã duyệt')
                            ELSE NULL END,
                       'PENDING'
                FROM slot_seq ss
                LEFT JOIN staff_substitutions sub
                    ON sub.class_id = ss.class_id
                   AND sub.lesson_date = ss.lesson_date
                   AND sub.session = ss.session
                   AND sub.period_no = ss.period_no
                   AND sub.status = 'ASSIGNED'
                LEFT JOIN max_curr mc ON mc.subject_id = ss.subject_id AND mc.grade = ss.grade_level
                LEFT JOIN curriculum_lessons cl ON ss.kind = 'LESSON'
                    AND cl.subject_id = ss.subject_id
                    AND cl.grade = ss.grade_level
                    AND cl.term_number = :termNumber
                    AND cl.lesson_no = LEAST(GREATEST(1, ((ss.week_number - 1) * ss.slots_per_week + ss.seq_in_week))::smallint, COALESCE(mc.max_no, 1))
                ON CONFLICT DO NOTHING
                """,
                new MapSqlParameterSource()
                        .addValue("rawMonday", rawMonday)
                        .addValue("weekStart", weekStart)
                        .addValue("weekEnd", weekEnd)
                        .addValue("versionId", publishedVerId)
                        .addValue("classId", classFilter)
                        .addValue("termId", term.getId())
                        .addValue("termNumber", term.getTermNumber()));

        // Liên kết ngược staff_substitutions.lesson_log_id nếu tiết tương lai vừa được khởi tạo
        namedJdbc.update("""
                UPDATE staff_substitutions sub
                SET lesson_log_id = ll.id
                FROM lesson_logs ll
                WHERE sub.lesson_log_id IS NULL
                  AND sub.status = 'ASSIGNED'
                  AND ll.term_id = :termId
                  AND ll.class_id = sub.class_id
                  AND ll.lesson_date = sub.lesson_date
                  AND ll.session = sub.session
                  AND ll.period_no = sub.period_no
                  AND ll.lesson_date BETWEEN :weekStart AND :weekEnd
                  AND (CAST(:classId AS BIGINT) IS NULL OR ll.class_id = :classId)
                """,
                new MapSqlParameterSource()
                        .addValue("termId", term.getId())
                        .addValue("weekStart", weekStart)
                        .addValue("weekEnd", weekEnd)
                        .addValue("classId", classFilter));
    }

    private void checkTeacherSlotConflict(
            Long termId,
            LocalDate lessonDate,
            int dayOfWeek,
            String session,
            int periodNo,
            Long teacherId,
            Long excludeEntryId,
            String teacherName,
            String errorCode) {
        String conflictClass = namedJdbc.query("""
                SELECT c.name
                FROM lesson_logs l
                JOIN classes c ON c.id = l.class_id
                WHERE l.lesson_date = :lessonDate
                  AND l.session = :session
                  AND l.period_no = :periodNo
                  AND (CAST(:excludeId AS BIGINT) IS NULL OR l.id <> :excludeId)
                  AND COALESCE(l.actual_teacher_id, l.scheduled_teacher_id) = :teacherId
                LIMIT 1
                """,
                new MapSqlParameterSource()
                        .addValue("lessonDate", lessonDate)
                        .addValue("session", session)
                        .addValue("periodNo", periodNo)
                        .addValue("excludeId", excludeEntryId)
                        .addValue("teacherId", teacherId),
                rs -> rs.next() ? rs.getString(1) : null);
        if (conflictClass != null) {
            throw new AppException(HttpStatus.CONFLICT, errorCode,
                    "Giáo viên " + teacherName + " bị trùng tiết dạy tại lớp " + conflictClass
                            + " vào " + sessionLabel(session) + " Tiết " + periodNo + " ngày " + lessonDate + ".");
        }

        String tkbConflictClass = namedJdbc.query("""
                SELECT c.name
                FROM timetable_entries te
                JOIN timetable_versions tv ON tv.id = te.version_id
                JOIN classes c ON c.id = te.class_id
                WHERE tv.term_id = :termId
                  AND tv.status = 'PUBLISHED'
                  AND te.day_of_week = :dow
                  AND te.session = :session
                  AND te.period_no = :periodNo
                  AND te.teacher_id = :teacherId
                  AND NOT EXISTS (
                      SELECT 1 FROM lesson_logs l
                      WHERE l.class_id = te.class_id
                        AND l.lesson_date = :lessonDate
                        AND l.session = te.session
                        AND l.period_no = te.period_no
                  )
                LIMIT 1
                """,
                new MapSqlParameterSource()
                        .addValue("termId", termId)
                        .addValue("dow", dayOfWeek)
                        .addValue("session", session)
                        .addValue("periodNo", periodNo)
                        .addValue("teacherId", teacherId)
                        .addValue("lessonDate", lessonDate),
                rs -> rs.next() ? rs.getString(1) : null);
        if (tkbConflictClass != null) {
            throw new AppException(HttpStatus.CONFLICT, errorCode,
                    "Giáo viên " + teacherName + " có tiết TKB trùng tại lớp " + tkbConflictClass
                            + " vào " + sessionLabel(session) + " Tiết " + periodNo + " ngày " + lessonDate + ".");
        }

        String unavailableReason = jdbc.query("""
                SELECT COALESCE(NULLIF(TRIM(reason), ''), 'Lịch bận cá nhân đã khai báo')
                FROM teacher_unavailability
                WHERE teacher_id = ? AND term_id = ? AND day_of_week = ? AND session = ? AND period_no = ?
                LIMIT 1
                """, rs -> rs.next() ? rs.getString(1) : null,
                teacherId, termId, dayOfWeek, session, periodNo);
        if (unavailableReason != null) {
            throw new AppException(HttpStatus.CONFLICT, errorCode,
                    "Giáo viên " + teacherName + " có lịch bận vào khung giờ này (" + unavailableReason + ").");
        }
    }

    private void checkRoomSlotConflict(
            Long termId,
            LocalDate lessonDate,
            int dayOfWeek,
            String session,
            int periodNo,
            Long roomId) {
        String roomBusyClass = jdbc.query("""
                SELECT c.name
                FROM lesson_logs l
                JOIN classes c ON c.id = l.class_id
                WHERE l.lesson_date = ? AND l.session = ? AND l.period_no = ? AND l.room_id = ?
                LIMIT 1
                """, rs -> rs.next() ? rs.getString(1) : null,
                lessonDate, session, periodNo, roomId);
        if (roomBusyClass != null) {
            throw new AppException(HttpStatus.CONFLICT, "MAKEUP_SLOT_CONFLICT",
                    "Phòng học đã được lớp " + roomBusyClass + " sử dụng tại khung giờ này.");
        }

        String tkbRoomBusy = jdbc.query("""
                SELECT c.name
                FROM timetable_entries te
                JOIN timetable_versions tv ON tv.id = te.version_id
                JOIN classes c ON c.id = te.class_id
                WHERE tv.term_id = ? AND tv.status = 'PUBLISHED'
                  AND te.day_of_week = ? AND te.session = ? AND te.period_no = ? AND te.room_id = ?
                  AND NOT EXISTS (
                      SELECT 1 FROM lesson_logs l
                      WHERE l.class_id = te.class_id
                        AND l.lesson_date = ?
                        AND l.session = te.session
                        AND l.period_no = te.period_no
                  )
                LIMIT 1
                """, rs -> rs.next() ? rs.getString(1) : null,
                termId, dayOfWeek, session, periodNo, roomId, lessonDate);
        if (tkbRoomBusy != null) {
            throw new AppException(HttpStatus.CONFLICT, "MAKEUP_SLOT_CONFLICT",
                    "Phòng học đã được xếp TKB cho lớp " + tkbRoomBusy + " tại khung giờ này.");
        }
    }

    private List<NormalizedAbsence> normalizeAndValidateClassAbsences(Long classId, List<LessonAbsenceInput> rawAbsences) {
        if (rawAbsences == null || rawAbsences.isEmpty()) {
            return List.of();
        }
        Set<Long> validStudents = new HashSet<>(jdbc.queryForList("""
                SELECT student_id FROM enrollments
                WHERE class_id = ? AND status IN ('STUDYING', 'GRADUATED')
                """, Long.class, classId));

        Set<Long> seen = new HashSet<>();
        List<NormalizedAbsence> normalized = new ArrayList<>(rawAbsences.size());
        for (LessonAbsenceInput item : rawAbsences) {
            if (!seen.add(item.studentId())) {
                throw invalid("Học sinh bị trùng lặp trong danh sách điểm danh vắng tiết.");
            }
            if (!validStudents.contains(item.studentId())) {
                throw invalid("Học sinh không thuộc danh sách lớp của tiết học này.");
            }
            String status = resolveAbsenceStatus(item.absenceStatus(), item.absenceType());
            String reason = blankToNull(item.reason() != null ? item.reason() : item.note());
            if (reason != null && reason.length() > 500) {
                reason = reason.substring(0, 500);
            }
            normalized.add(new NormalizedAbsence(item.studentId(), status, reason));
        }
        return normalized;
    }

    private static String resolveAbsenceStatus(String rawStatus, String rawType) {
        String candidate = blankToNull(rawStatus) != null ? rawStatus : rawType;
        if (candidate == null) {
            throw invalid("Thiếu trạng thái vắng tiết của học sinh.");
        }
        String norm = candidate.trim().toUpperCase(Locale.ROOT);
        return switch (norm) {
            case "EXCUSED", "EXCUSED_ABSENCE" -> "EXCUSED_ABSENCE";
            case "UNEXCUSED", "UNEXCUSED_ABSENCE" -> "UNEXCUSED_ABSENCE";
            case "LATE" -> "LATE";
            default -> throw invalid("Trạng thái điểm danh vắng tiết không hợp lệ.");
        };
    }

    private LockedEntryContext lockEntryForUpdate(Long entryId) {
        LockedEntryContext ctx = jdbc.query("""
                SELECT l.id, l.term_id, l.class_id, l.week_id, w.status AS week_status,
                       l.lesson_date, l.day_of_week, l.session, l.period_no,
                       l.subject_id, l.kind, l.lesson_mode,
                       l.scheduled_teacher_id, l.actual_teacher_id, l.room_id,
                       l.ppct_lesson_no, l.planned_title, l.lesson_title,
                       l.comment, l.rating, l.status, l.version
                FROM lesson_logs l
                JOIN lesson_log_weeks w ON w.id = l.week_id
                WHERE l.id = ?
                FOR UPDATE OF l, w
                """, rs -> rs.next() ? new LockedEntryContext(
                rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getString(5),
                rs.getDate(6).toLocalDate(), rs.getInt(7), rs.getString(8), rs.getInt(9),
                rs.getString(10), rs.getString(11), rs.getString(12),
                rs.getObject(13, Long.class), rs.getObject(14, Long.class), rs.getObject(15, Long.class),
                rs.getObject(16, Integer.class), rs.getString(17), rs.getString(18),
                rs.getString(19), rs.getString(20), rs.getString(21), rs.getLong(22)) : null, entryId);
        if (ctx == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "LESSON_LOG_NOT_FOUND",
                    "Không tìm thấy dòng tiết học trong sổ đầu bài.");
        }
        return ctx;
    }

    private boolean isHomeroomTeacherOf(UserPrincipal p, Long classId) {
        if (access.homeroom(p, classId)) {
            return true;
        }
        if (!isTeacher(p)) {
            return false;
        }
        Boolean matchesClass = jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM classes WHERE id = ? AND homeroom_teacher_id = ?)",
                Boolean.class, classId, p.getId());
        return Boolean.TRUE.equals(matchesClass);
    }

    private void assertSlotTeacher(LockedEntryContext ctx, UserPrincipal p) {
        Long effectiveTeacherId = ctx.actualTeacherId() != null ? ctx.actualTeacherId() : ctx.scheduledTeacherId();
        if (effectiveTeacherId != null) {
            if (!effectiveTeacherId.equals(p.getId())) {
                throw forbidden("Chỉ giáo viên trực tiếp giảng dạy tiết học này mới được phép ghi và ký sổ đầu bài.");
            }
            return;
        }
        if (("SALUTE".equals(ctx.kind()) || "HOMEROOM".equals(ctx.kind())) && isHomeroomTeacherOf(p, ctx.classId())) {
            return;
        }
        throw forbidden("Chỉ giáo viên trực tiếp giảng dạy tiết học này mới được phép ghi và ký sổ đầu bài.");
    }

    private static void assertWeekOpen(String weekStatus) {
        if ("APPROVED".equals(weekStatus)) {
            throw new AppException(HttpStatus.CONFLICT, "WEEK_APPROVED_LOCKED",
                    "Sổ đầu bài tuần này đã được phê duyệt khóa. Vui lòng gửi yêu cầu mở khóa để chỉnh sửa.");
        }
    }

    private void assertCanReadClassWeek(UserPrincipal p, ClassEntity schoolClass, Term term) {
        if (isManager(p) || isHomeroomTeacherOf(p, schoolClass.getId())) {
            return;
        }
        if (isTeacher(p)) {
            Set<Long> readable = access.readableClasses(p, schoolClass.getAcademicYear().getId());
            if (readable.contains(schoolClass.getId())) {
                return;
            }
            Boolean teachesSlot = jdbc.queryForObject("""
                    SELECT EXISTS (
                        SELECT 1 FROM timetable_entries te
                        JOIN timetable_versions tv ON tv.id = te.version_id
                        WHERE tv.term_id = ? AND tv.status = 'PUBLISHED'
                          AND te.class_id = ? AND te.teacher_id = ?
                    ) OR EXISTS (
                        SELECT 1 FROM teaching_assignments ta
                        WHERE ta.class_id = ? AND ta.teacher_id = ?
                          AND (ta.term_id = ? OR ta.term_id IS NULL)
                    ) OR EXISTS (
                        SELECT 1 FROM lesson_logs l
                        WHERE l.term_id = ? AND l.class_id = ?
                          AND (l.actual_teacher_id = ? OR l.scheduled_teacher_id = ?)
                    )
                    """, Boolean.class,
                    term.getId(), schoolClass.getId(), p.getId(),
                    schoolClass.getId(), p.getId(), term.getId(),
                    term.getId(), schoolClass.getId(), p.getId(), p.getId());
            if (Boolean.TRUE.equals(teachesSlot)) {
                return;
            }
        }
        throw forbidden("Bạn không có quyền xem sổ đầu bài tuần của lớp " + schoolClass.getName() + ".");
    }

    private Long resolveReadableScheduleTeacherId(Long requestedTeacherId, UserPrincipal p) {
        if (requestedTeacherId == null || requestedTeacherId.equals(p.getId())) {
            return p.getId();
        }
        if (isManager(p)) {
            loadUserBasic(requestedTeacherId);
            return requestedTeacherId;
        }
        if (isDepartmentHeadSharingDepartment(p, requestedTeacherId)) {
            loadUserBasic(requestedTeacherId);
            return requestedTeacherId;
        }
        throw forbidden("Giáo viên chỉ được xem lịch báo giảng tuần của chính mình.");
    }

    private boolean isDepartmentHeadSharingDepartment(UserPrincipal viewer, Long targetTeacherId) {
        Set<String> headDepts = new HashSet<>();
        if (viewer.getGrants() != null) {
            for (GrantDto g : viewer.getGrants()) {
                if ("to_truong".equals(g.getRoleId())) {
                    if ("DEPARTMENT".equals(g.getScopeType()) && g.getScopeId() != null) {
                        headDepts.addAll(expandDepartmentAlias(g.getScopeId()));
                    } else if ("GLOBAL".equals(g.getScopeType()) && "*".equals(g.getScopeId())) {
                        headDepts.addAll(loadUserDepartments(viewer.getId()));
                    }
                }
            }
        }
        headDepts.addAll(jdbc.queryForList("""
                SELECT dm.department_id FROM department_members dm
                JOIN departments d ON d.id = dm.department_id
                WHERE dm.user_id = ? AND dm.role_in_dept = 'HEAD' AND d.is_active = TRUE
                """, String.class, viewer.getId()));
        if (headDepts.isEmpty()) {
            return false;
        }
        Set<String> targetDepts = loadUserDepartments(targetTeacherId);
        for (String d : headDepts) {
            if (targetDepts.contains(d)) {
                return true;
            }
        }
        return false;
    }

    private Set<String> loadUserDepartments(Long userId) {
        Set<String> depts = new HashSet<>();
        depts.addAll(jdbc.queryForList("""
                SELECT dm.department_id FROM department_members dm
                JOIN departments d ON d.id = dm.department_id
                WHERE dm.user_id = ? AND d.is_active = TRUE
                """, String.class, userId));
        depts.addAll(jdbc.queryForList("""
                SELECT sp.department_id FROM staff_profiles sp
                JOIN departments d ON d.id = sp.department_id
                WHERE sp.user_id = ? AND d.is_active = TRUE
                """, String.class, userId));
        depts.addAll(jdbc.queryForList("""
                SELECT scope_id FROM user_role_scopes
                WHERE user_id = ? AND scope_type = 'DEPARTMENT'
                """, String.class, userId));
        Set<String> expanded = new HashSet<>();
        for (String d : depts) {
            expanded.addAll(expandDepartmentAlias(d));
        }
        return expanded;
    }

    private static Set<String> expandDepartmentAlias(String deptId) {
        if (deptId == null) {
            return Set.of();
        }
        return switch (deptId) {
            case "TO_TOAN_TIN" -> Set.of("TO_TOAN_TIN", "TO_TOAN", "TO_TIN_HOC");
            case "TO_LY_HOA_SINH" -> Set.of("TO_LY_HOA_SINH", "TO_LY_CONG_NGHE", "TO_HOA_SINH");
            case "TO_SU_DIA_CD" -> Set.of("TO_SU_DIA_CD", "TO_SU_DIA_KTPL");
            default -> Set.of(deptId);
        };
    }

    private Map<String, Object> loadUserBasic(Long userId) {
        Map<String, Object> teacherRow = jdbc.query("""
                SELECT id, code, full_name FROM users WHERE id = ?
                """, rs -> rs.next() ? Map.of(
                "id", rs.getLong(1),
                "code", Objects.toString(rs.getString(2), ""),
                "fullName", rs.getString(3)) : null, userId);
        if (teacherRow == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "TEACHER_NOT_FOUND", "Không tìm thấy hồ sơ giáo viên.");
        }
        return teacherRow;
    }

    private String requireActiveTeacherName(Long teacherId) {
        String name = jdbc.query("""
                SELECT u.full_name
                FROM users u
                WHERE u.id = ? AND u.status = 'ACTIVE'
                  AND (
                      EXISTS (SELECT 1 FROM user_role_scopes g WHERE g.user_id = u.id
                              AND g.role_id IN ('teacher','gv_bomon','gv_chunhiem','to_truong','to_pho'))
                      OR EXISTS (SELECT 1 FROM teaching_assignments a WHERE a.teacher_id = u.id)
                      OR EXISTS (SELECT 1 FROM staff_profiles sp WHERE sp.user_id = u.id
                                 AND sp.position IN ('GIAO_VIEN','TO_TRUONG','TO_PHO'))
                  )
                """, rs -> rs.next() ? rs.getString(1) : null, teacherId);
        if (name == null) {
            throw invalid("Tài khoản được chọn không phải giáo viên đang hoạt động.");
        }
        return name;
    }

    private String lookupSuggestedTitle(String subjectId, int grade, int termNumber, Integer ppctNo) {
        if (ppctNo == null || ppctNo <= 0) {
            return null;
        }
        return jdbc.query("""
                SELECT lesson_title FROM curriculum_lessons
                WHERE subject_id = ? AND grade = ? AND term_number = ?
                  AND lesson_no = LEAST(?, COALESCE((SELECT MAX(lesson_no) FROM curriculum_lessons WHERE subject_id = ? AND grade = ? AND term_number = ?), ?))
                LIMIT 1
                """, rs -> rs.next() ? rs.getString(1) : null,
                subjectId, grade, termNumber, ppctNo, subjectId, grade, termNumber, ppctNo);
    }

    private LessonLogEntryDto loadSingleEntryDto(Long entryId, Long viewerId) {
        List<LessonLogEntryDto> list = loadEntryDtos(
                "WHERE l.id = :entryId",
                new MapSqlParameterSource("entryId", entryId),
                viewerId);
        if (list.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "LESSON_LOG_NOT_FOUND",
                    "Không tìm thấy tiết học trong sổ đầu bài.");
        }
        return list.getFirst();
    }

    private List<LessonLogEntryDto> loadEntryDtos(String whereAndOrderClause, MapSqlParameterSource params, Long viewerId) {
        record RawEntry(
                Long id, Long timetableEntryId, Long termId, Long weekId, int weekNumber, String weekStatus,
                Long classId, String className, int grade, int fallbackStudentCount, Long homeroomTeacherId,
                LocalDate lessonDate, int dayOfWeek, String session, int periodNo,
                String startTime, String endTime,
                String subjectId, String subjectName, String kind, String lessonMode,
                Long scheduledTeacherId, String scheduledTeacherName,
                Long actualTeacherId, String actualTeacherName,
                Long roomId, String roomName,
                Integer ppctLessonNo, Integer suggestedPpctNo, String suggestedTitle,
                String plannedTitle, String teachingAids,
                String lessonTitle, String comment, String rating, String substituteReason,
                int absentCount, String status, String signedByName, Instant signedAt, long version) {}

        List<RawEntry> rows = namedJdbc.query("""
                SELECT l.id,
                       l.timetable_entry_id,
                       l.term_id,
                       l.week_id,
                       w.week_number,
                       w.status AS week_status,
                       l.class_id,
                       c.name AS class_name,
                       c.grade_level,
                       c.student_count,
                       c.homeroom_teacher_id,
                       l.lesson_date,
                       l.day_of_week,
                       l.session,
                       l.period_no,
                       tp.start_time,
                       tp.end_time,
                       l.subject_id,
                       s.name AS subject_name,
                       l.kind,
                       l.lesson_mode,
                       l.scheduled_teacher_id,
                       stu.full_name AS scheduled_teacher_name,
                       l.actual_teacher_id,
                       atu.full_name AS actual_teacher_name,
                       l.room_id,
                       COALESCE(r.name, r.code) AS room_name,
                       l.ppct_lesson_no,
                       COALESCE(l.ppct_lesson_no, cl_def.lesson_no) AS suggested_ppct_no,
                       COALESCE(cl_cur.lesson_title, cl_def.lesson_title) AS suggested_title,
                       l.planned_title,
                       l.teaching_aids,
                       l.lesson_title,
                       l.comment,
                       l.rating,
                       l.substitute_reason,
                       l.absent_count,
                       l.status,
                       sbu.full_name AS signed_by_name,
                       l.signed_at,
                       l.version
                FROM lesson_logs l
                JOIN lesson_log_weeks w ON w.id = l.week_id
                JOIN terms t ON t.id = l.term_id
                JOIN classes c ON c.id = l.class_id
                JOIN subjects s ON s.id = l.subject_id
                JOIN timetable_periods tp ON tp.session = l.session AND tp.period_no = l.period_no
                LEFT JOIN users stu ON stu.id = l.scheduled_teacher_id
                LEFT JOIN users atu ON atu.id = l.actual_teacher_id
                LEFT JOIN rooms r ON r.id = l.room_id
                LEFT JOIN users sbu ON sbu.id = l.signed_by
                LEFT JOIN curriculum_lessons cl_cur ON l.kind = 'LESSON'
                    AND cl_cur.subject_id = l.subject_id
                    AND cl_cur.grade = c.grade_level
                    AND cl_cur.term_number = t.term_number
                    AND cl_cur.lesson_no = l.ppct_lesson_no
                LEFT JOIN curriculum_lessons cl_def ON l.kind = 'LESSON'
                    AND cl_def.subject_id = l.subject_id
                    AND cl_def.grade = c.grade_level
                    AND cl_def.term_number = t.term_number
                    AND cl_def.lesson_no = 1
                """ + whereAndOrderClause,
                params,
                (rs, i) -> new RawEntry(
                        rs.getLong(1), rs.getObject(2, Long.class), rs.getLong(3), rs.getLong(4),
                        rs.getInt(5), rs.getString(6),
                        rs.getLong(7), rs.getString(8), rs.getInt(9), rs.getInt(10), rs.getObject(11, Long.class),
                        rs.getDate(12).toLocalDate(), rs.getInt(13), rs.getString(14), rs.getInt(15),
                        TIME_FMT.format(rs.getTime(16).toLocalTime()),
                        TIME_FMT.format(rs.getTime(17).toLocalTime()),
                        rs.getString(18), rs.getString(19), rs.getString(20), rs.getString(21),
                        rs.getObject(22, Long.class), rs.getString(23),
                        rs.getObject(24, Long.class), rs.getString(25),
                        rs.getObject(26, Long.class), rs.getString(27),
                        rs.getObject(28, Integer.class), rs.getObject(29, Integer.class), rs.getString(30),
                        rs.getString(31), rs.getString(32),
                        rs.getString(33), rs.getString(34), rs.getString(35), rs.getString(36),
                        rs.getInt(37), rs.getString(38), rs.getString(39), toInstant(rs.getTimestamp(40)), rs.getLong(41)));

        if (rows.isEmpty()) {
            return List.of();
        }

        List<Long> logIds = rows.stream().map(RawEntry::id).toList();
        Set<Long> classIds = rows.stream().map(RawEntry::classId).collect(Collectors.toSet());
        Set<Long> weekIds = rows.stream().map(RawEntry::weekId).collect(Collectors.toSet());

        Map<Long, List<LessonAbsenceDto>> absencesByLogId = new HashMap<>();
        namedJdbc.query("""
                SELECT a.lesson_log_id, a.student_id, st.student_code, u.full_name, a.absence_status, a.reason
                FROM lesson_log_absences a
                JOIN students st ON st.id = a.student_id
                JOIN users u ON u.id = st.id
                WHERE a.lesson_log_id IN (:logIds)
                ORDER BY st.first_name NULLS LAST, st.last_name NULLS LAST, st.student_code ASC
                """, new MapSqlParameterSource("logIds", logIds), rs -> {
            long logId = rs.getLong(1);
            String fullName = rs.getString(4);
            String absStatus = rs.getString(5);
            String absType = absenceTypeFromStatus(absStatus);
            String reason = rs.getString(6);
            absencesByLogId.computeIfAbsent(logId, k -> new ArrayList<>())
                    .add(new LessonAbsenceDto(
                            rs.getLong(2),
                            rs.getString(3),
                            fullName,
                            fullName,
                            absType,
                            absenceTypeLabel(absType),
                            absStatus,
                            absenceStatusLabel(absStatus),
                            reason,
                            reason));
        });

        Map<Long, Integer> studyingCountByClass = new HashMap<>();
        namedJdbc.query("""
                SELECT class_id, COUNT(*)
                FROM enrollments
                WHERE class_id IN (:classIds) AND status = 'STUDYING'
                GROUP BY class_id
                """, new MapSqlParameterSource("classIds", classIds), rs -> {
            studyingCountByClass.put(rs.getLong(1), rs.getInt(2));
        });

        Set<Long> weeksWithPendingUnlock = new HashSet<>(namedJdbc.queryForList("""
                SELECT DISTINCT week_id
                FROM lesson_log_unlock_requests
                WHERE week_id IN (:weekIds) AND status = 'PENDING'
                """, new MapSqlParameterSource("weekIds", weekIds), Long.class));

        List<LessonLogEntryDto> dtos = new ArrayList<>(rows.size());
        for (RawEntry r : rows) {
            Long effTeacher = r.actualTeacherId() != null ? r.actualTeacherId()
                    : (r.scheduledTeacherId() != null ? r.scheduledTeacherId() : r.homeroomTeacherId());
            boolean canEdit = "OPEN".equals(r.weekStatus()) && viewerId != null && Objects.equals(effTeacher, viewerId);
            boolean weekLocked = "APPROVED".equals(r.weekStatus());
            boolean unlockRequested = weekLocked && weeksWithPendingUnlock.contains(r.weekId());

            String resolvedSuggestedTitle = switch (r.kind()) {
                case "SALUTE" -> defaultSaluteTitle(r.weekNumber());
                case "HOMEROOM" -> defaultHomeroomTitle(r.weekNumber());
                default -> r.suggestedTitle();
            };
            String resolvedPlannedTitle = blankToNull(r.plannedTitle()) != null
                    ? r.plannedTitle()
                    : resolvedSuggestedTitle;
            String resolvedLessonTitle = "PENDING".equals(r.status())
                    ? ""
                    : Objects.toString(r.lessonTitle(), "");
            Integer resolvedPpctNumber = r.ppctLessonNo() != null ? r.ppctLessonNo() : r.suggestedPpctNo();

            List<LessonAbsenceDto> absences = absencesByLogId.getOrDefault(r.id(), List.of());
            int totalStudents = studyingCountByClass.getOrDefault(r.classId(), r.fallbackStudentCount());
            int absentCount = Math.max(r.absentCount(), absences.size());
            int presentCount = Math.max(0, totalStudents - absentCount);
            boolean signed = "SIGNED".equals(r.status());

            dtos.add(new LessonLogEntryDto(
                    r.id(),
                    r.timetableEntryId(),
                    r.termId(),
                    r.weekId(),
                    r.weekNumber(),
                    r.weekStatus(),
                    weekStatusLabel(unlockRequested ? "UNLOCK_REQUESTED" : r.weekStatus()),
                    weekLocked,
                    unlockRequested,
                    r.classId(),
                    r.className(),
                    r.grade(),
                    r.lessonDate(),
                    r.dayOfWeek(),
                    dayLabel(r.dayOfWeek()),
                    r.session(),
                    sessionLabel(r.session()),
                    r.periodNo(),
                    r.startTime() + " - " + r.endTime(),
                    r.subjectId(),
                    r.subjectName(),
                    r.kind(),
                    kindLabel(r.kind()),
                    r.lessonMode(),
                    lessonModeLabel(r.lessonMode()),
                    r.lessonMode(),
                    lessonModeLabel(r.lessonMode()),
                    r.scheduledTeacherId(),
                    r.scheduledTeacherName(),
                    r.actualTeacherId(),
                    r.actualTeacherName(),
                    r.roomId(),
                    r.roomName(),
                    resolvedPpctNumber,
                    r.ppctLessonNo(),
                    r.suggestedPpctNo(),
                    resolvedSuggestedTitle,
                    resolvedPlannedTitle,
                    r.teachingAids(),
                    resolvedLessonTitle,
                    absences,
                    absences,
                    absentCount,
                    presentCount,
                    totalStudents,
                    Objects.toString(r.comment(), ""),
                    r.rating(),
                    ratingLabel(r.rating()),
                    r.substituteReason(),
                    r.status(),
                    entryStatusLabel(r.status()),
                    signed,
                    toOffset(r.signedAt()),
                    r.signedByName(),
                    canEdit,
                    r.version()));
        }
        return dtos;
    }

    private WeekMetaRow loadWeekMeta(Long weekId, boolean forUpdate) {
        String lockClause = forUpdate ? " FOR UPDATE OF w" : "";
        WeekMetaRow meta = jdbc.query("""
                SELECT w.id, w.class_id, c.name, c.grade_level, c.homeroom_teacher_id,
                       COALESCE(ht.full_name, 'Chưa phân công') AS hr_name,
                       w.term_id, t.term_number, t.name AS term_name,
                       w.week_number, w.week_start, w.week_end, w.status, w.homeroom_note,
                       abu.full_name AS approved_by_name, w.approved_at, w.review_notes,
                       rbu.full_name AS reopened_by_name, w.reopened_at, w.reopen_reason, w.version
                FROM lesson_log_weeks w
                JOIN classes c ON c.id = w.class_id
                JOIN terms t ON t.id = w.term_id
                LEFT JOIN users ht ON ht.id = c.homeroom_teacher_id
                LEFT JOIN users abu ON abu.id = w.approved_by
                LEFT JOIN users rbu ON rbu.id = w.reopened_by
                WHERE w.id = ?
                """ + lockClause, rs -> rs.next() ? new WeekMetaRow(
                rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getInt(4), rs.getObject(5, Long.class),
                rs.getString(6), rs.getLong(7), rs.getInt(8), rs.getString(9),
                rs.getInt(10), rs.getDate(11).toLocalDate(), rs.getDate(12).toLocalDate(),
                rs.getString(13), rs.getString(14),
                rs.getString(15), toInstant(rs.getTimestamp(16)), rs.getString(17),
                rs.getString(18), toInstant(rs.getTimestamp(19)), rs.getString(20), rs.getLong(21)) : null, weekId);
        if (meta == null) {
            throw new AppException(HttpStatus.NOT_FOUND, "LESSON_WEEK_NOT_FOUND", "Không tìm thấy tuần sổ đầu bài.");
        }
        return meta;
    }

    private ClassWeekDto buildClassWeekDto(Long weekId, UserPrincipal p) {
        WeekMetaRow w = loadWeekMeta(weekId, false);
        List<PeriodSlotDto> periods = loadPeriodSlots();
        List<LessonLogEntryDto> entries = loadEntryDtos("""
                WHERE l.week_id = :weekId
                ORDER BY l.day_of_week ASC, (l.session = 'MORNING') DESC, l.period_no ASC
                """, new MapSqlParameterSource("weekId", weekId), p.getId());

        List<RosterStudentDto> roster = loadClassRoster(w.classId());
        List<UnlockRequestDto> unlockRequests = queryUnlockRequests(weekId, null, null, null, null);
        int pendingUnlockCount = (int) unlockRequests.stream()
                .filter(u -> "PENDING".equals(u.status()))
                .count();

        String effectiveStatus = ("APPROVED".equals(w.status()) && pendingUnlockCount > 0)
                ? "UNLOCK_REQUESTED"
                : w.status();
        WeekApprovalDto approval = buildWeekApprovalDtoFromEntries(w, entries, pendingUnlockCount);

        boolean canApprove = isManager(p) && "OPEN".equals(w.status());
        boolean hasSlot = entries.stream().anyMatch(e -> Objects.equals(
                e.actualTeacherId() != null ? e.actualTeacherId() : e.scheduledTeacherId(), p.getId()))
                || isHomeroomTeacherOf(p, w.classId());
        boolean canRequestUnlock = "APPROVED".equals(w.status()) && hasSlot;

        return new ClassWeekDto(
                w.id(),
                w.classId(),
                w.className(),
                w.grade(),
                w.homeroomTeacherId(),
                w.homeroomTeacherName(),
                w.termId(),
                w.termNumber(),
                w.termName(),
                w.weekNumber(),
                w.weekStart(),
                w.weekEnd(),
                w.weekStart(),
                w.weekEnd(),
                effectiveStatus,
                weekStatusLabel(effectiveStatus),
                w.homeroomNote(),
                w.approvedByName(),
                toOffset(w.approvedAt()),
                w.reviewNotes(),
                w.reopenedByName(),
                toOffset(w.reopenedAt()),
                w.reopenReason(),
                canApprove,
                canRequestUnlock,
                w.version(),
                approval,
                periods,
                entries,
                roster,
                unlockRequests);
    }

    private WeekApprovalDto buildSingleWeekApprovalDto(Long weekId) {
        List<WeekApprovalDto> list = namedJdbc.query(weekApprovalSelectSql() + " WHERE w.id = :weekId",
                new MapSqlParameterSource("weekId", weekId),
                (rs, i) -> mapWeekApprovalRow(rs));
        if (list.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "LESSON_WEEK_NOT_FOUND", "Không tìm thấy tuần sổ đầu bài.");
        }
        return list.getFirst();
    }

    private List<WeekApprovalDto> loadWeekApprovals(Long termId, LocalDate fromDate, LocalDate toDate, Long classId) {
        return namedJdbc.query(weekApprovalSelectSql() + """
                 WHERE (CAST(:termId AS BIGINT) IS NULL OR w.term_id = :termId)
                   AND (CAST(:classId AS BIGINT) IS NULL OR w.class_id = :classId)
                   AND (CAST(:fromDate AS DATE) IS NULL OR w.week_end >= :fromDate)
                   AND (CAST(:toDate AS DATE) IS NULL OR w.week_start <= :toDate)
                 ORDER BY c.grade_level ASC, c.name ASC, w.week_number DESC
                """,
                new MapSqlParameterSource()
                        .addValue("termId", termId)
                        .addValue("classId", classId)
                        .addValue("fromDate", fromDate)
                        .addValue("toDate", toDate),
                (rs, i) -> mapWeekApprovalRow(rs));
    }

    private static String weekApprovalSelectSql() {
        return """
                SELECT w.id, w.term_id, w.week_number, w.week_start, w.week_end,
                       w.class_id, c.name AS class_name,
                       COALESCE(ht.full_name, 'Chưa phân công') AS hr_name,
                       (SELECT COUNT(*) FROM lesson_logs l WHERE l.week_id = w.id) AS total_periods,
                       (SELECT COUNT(*) FROM lesson_logs l WHERE l.week_id = w.id AND l.status = 'SIGNED') AS signed_periods,
                       (SELECT COUNT(*) FROM lesson_logs l WHERE l.week_id = w.id AND l.status = 'RECORDED') AS recorded_periods,
                       (SELECT COUNT(*) FROM lesson_logs l WHERE l.week_id = w.id AND l.status = 'PENDING') AS pending_periods,
                       (SELECT COUNT(*) FROM lesson_logs l WHERE l.week_id = w.id AND l.lesson_mode = 'SUBSTITUTE') AS sub_periods,
                       (SELECT COUNT(*) FROM lesson_logs l WHERE l.week_id = w.id AND l.lesson_mode = 'MAKEUP') AS makeup_periods,
                       w.status, abu.full_name AS approved_by_name, w.approved_at,
                       COALESCE(w.review_notes, w.homeroom_note) AS note,
                       (SELECT COUNT(*) FROM lesson_log_unlock_requests r WHERE r.week_id = w.id AND r.status = 'PENDING') AS pending_unlocks
                FROM lesson_log_weeks w
                JOIN classes c ON c.id = w.class_id
                LEFT JOIN users ht ON ht.id = c.homeroom_teacher_id
                LEFT JOIN users abu ON abu.id = w.approved_by
                """;
    }

    private static WeekApprovalDto mapWeekApprovalRow(ResultSet rs) throws SQLException {
        String rawStatus = rs.getString(15);
        int pendingUnlocks = rs.getInt(19);
        String effStatus = ("APPROVED".equals(rawStatus) && pendingUnlocks > 0) ? "UNLOCK_REQUESTED" : rawStatus;
        LocalDate start = rs.getDate(4).toLocalDate();
        LocalDate end = rs.getDate(5).toLocalDate();
        return new WeekApprovalDto(
                rs.getLong(1),
                rs.getLong(2),
                rs.getInt(3),
                start,
                end,
                start,
                end,
                rs.getLong(6),
                rs.getString(7),
                rs.getString(8),
                rs.getInt(9),
                rs.getInt(10),
                rs.getInt(11),
                rs.getInt(12),
                rs.getInt(13),
                rs.getInt(14),
                effStatus,
                weekStatusLabel(effStatus),
                rs.getString(16),
                toOffset(toInstant(rs.getTimestamp(17))),
                rs.getString(18),
                pendingUnlocks);
    }

    private static WeekApprovalDto buildWeekApprovalDtoFromEntries(
            WeekMetaRow w, List<LessonLogEntryDto> entries, int pendingUnlocks) {
        int total = entries.size();
        int signed = (int) entries.stream().filter(LessonLogEntryDto::signed).count();
        int recordedUnsigned = (int) entries.stream().filter(e -> "RECORDED".equals(e.status())).count();
        int unrecorded = (int) entries.stream().filter(e -> "PENDING".equals(e.status())).count();
        int sub = (int) entries.stream().filter(e -> "SUBSTITUTE".equals(e.lessonMode())).count();
        int makeup = (int) entries.stream().filter(e -> "MAKEUP".equals(e.lessonMode())).count();
        String effStatus = ("APPROVED".equals(w.status()) && pendingUnlocks > 0) ? "UNLOCK_REQUESTED" : w.status();
        String note = blankToNull(w.reviewNotes()) != null ? w.reviewNotes() : w.homeroomNote();

        return new WeekApprovalDto(
                w.id(),
                w.termId(),
                w.weekNumber(),
                w.weekStart(),
                w.weekEnd(),
                w.weekStart(),
                w.weekEnd(),
                w.classId(),
                w.className(),
                w.homeroomTeacherName(),
                total,
                signed,
                recordedUnsigned,
                unrecorded,
                sub,
                makeup,
                effStatus,
                weekStatusLabel(effStatus),
                w.approvedByName(),
                toOffset(w.approvedAt()),
                note,
                pendingUnlocks);
    }

    private List<PeriodSlotDto> loadPeriodSlots() {
        return jdbc.query("""
                SELECT session, period_no, start_time, end_time
                FROM timetable_periods
                ORDER BY (session = 'MORNING') DESC, period_no ASC
                """, (rs, i) -> {
            String sess = rs.getString(1);
            int pNo = rs.getInt(2);
            String st = TIME_FMT.format(rs.getTime(3).toLocalTime());
            String et = TIME_FMT.format(rs.getTime(4).toLocalTime());
            return new PeriodSlotDto(sess, sessionLabel(sess), pNo, st, et, st + " - " + et);
        });
    }

    private List<RosterStudentDto> loadClassRoster(Long classId) {
        return jdbc.query("""
                SELECT s.id, s.student_code, u.full_name
                FROM enrollments e
                JOIN students s ON s.id = e.student_id
                JOIN users u ON u.id = s.id
                WHERE e.class_id = ? AND e.status = 'STUDYING'
                ORDER BY s.first_name NULLS LAST, s.last_name NULLS LAST, s.student_code ASC
                """, (rs, i) -> new RosterStudentDto(rs.getLong(1), rs.getString(2), rs.getString(3)), classId);
    }

    private Map<String, List<RosterStudentDto>> loadClassRostersByStringKey(Set<Long> classIds) {
        if (classIds.isEmpty()) {
            return Map.of();
        }
        Map<String, List<RosterStudentDto>> map = new LinkedHashMap<>();
        for (Long cid : classIds) {
            map.put(cid.toString(), new ArrayList<>());
        }
        namedJdbc.query("""
                SELECT e.class_id, s.id, s.student_code, u.full_name
                FROM enrollments e
                JOIN students s ON s.id = e.student_id
                JOIN users u ON u.id = s.id
                WHERE e.class_id IN (:classIds) AND e.status = 'STUDYING'
                ORDER BY e.class_id ASC, s.first_name NULLS LAST, s.last_name NULLS LAST, s.student_code ASC
                """, new MapSqlParameterSource("classIds", classIds), rs -> {
            String key = Long.toString(rs.getLong(1));
            map.computeIfAbsent(key, k -> new ArrayList<>())
                    .add(new RosterStudentDto(rs.getLong(2), rs.getString(3), rs.getString(4)));
        });
        return map;
    }

    private UnlockRequestDto loadSingleUnlockRequestDto(Long requestId) {
        List<UnlockRequestDto> list = namedJdbc.query(unlockRequestSelectSql() + " WHERE r.id = :requestId",
                new MapSqlParameterSource("requestId", requestId),
                (rs, i) -> mapUnlockRequest(rs));
        if (list.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "UNLOCK_REQUEST_NOT_FOUND",
                    "Không tìm thấy yêu cầu mở khóa.");
        }
        return list.getFirst();
    }

    private List<UnlockRequestDto> queryUnlockRequests(
            Long weekId, Long termId, Long classId, Long requesterId, String status) {
        return namedJdbc.query(unlockRequestSelectSql() + """
                 WHERE (CAST(:weekId AS BIGINT) IS NULL OR r.week_id = :weekId)
                   AND (CAST(:termId AS BIGINT) IS NULL OR w.term_id = :termId)
                   AND (CAST(:classId AS BIGINT) IS NULL OR w.class_id = :classId)
                   AND (CAST(:requesterId AS BIGINT) IS NULL OR r.requester_id = :requesterId)
                   AND (CAST(:status AS VARCHAR) IS NULL OR r.status = :status)
                 ORDER BY (r.status = 'PENDING') DESC, r.created_at DESC, r.id DESC
                """,
                new MapSqlParameterSource()
                        .addValue("weekId", weekId)
                        .addValue("termId", termId)
                        .addValue("classId", classId)
                        .addValue("requesterId", requesterId)
                        .addValue("status", status),
                (rs, i) -> mapUnlockRequest(rs));
    }

    private static String unlockRequestSelectSql() {
        return """
                SELECT r.id, r.week_id, w.term_id, w.class_id, c.name AS class_name,
                       w.week_number, w.week_start, w.week_end,
                       r.lesson_log_id, l.lesson_date, l.period_no, l.session, s.name AS subject_name,
                       r.requester_id, req_u.full_name AS requester_name,
                       r.reason, r.status,
                       r.reviewer_id, rev_u.full_name AS reviewer_name,
                       r.review_notes, r.reviewed_at, r.created_at, r.version
                FROM lesson_log_unlock_requests r
                JOIN lesson_log_weeks w ON w.id = r.week_id
                JOIN classes c ON c.id = w.class_id
                JOIN users req_u ON req_u.id = r.requester_id
                LEFT JOIN lesson_logs l ON l.id = r.lesson_log_id
                LEFT JOIN subjects s ON s.id = l.subject_id
                LEFT JOIN users rev_u ON rev_u.id = r.reviewer_id
                """;
    }

    private static UnlockRequestDto mapUnlockRequest(ResultSet rs) throws SQLException {
        String sess = rs.getString(12);
        String st = rs.getString(17);
        Long entryId = rs.getObject(9, Long.class);
        String reviewerName = rs.getString(19);
        String reviewNote = rs.getString(20);
        return new UnlockRequestDto(
                rs.getLong(1),
                rs.getLong(2),
                rs.getLong(3),
                rs.getLong(4),
                rs.getString(5),
                rs.getInt(6),
                rs.getDate(7).toLocalDate(),
                rs.getDate(8).toLocalDate(),
                entryId,
                entryId,
                rs.getDate(10) == null ? null : rs.getDate(10).toLocalDate(),
                rs.getObject(11, Integer.class),
                sess,
                sess == null ? null : sessionLabel(sess),
                rs.getString(13),
                rs.getLong(14),
                rs.getString(15),
                rs.getString(16),
                st,
                unlockStatusLabel(st),
                rs.getObject(18, Long.class),
                reviewerName,
                reviewerName,
                reviewNote,
                reviewNote,
                toOffset(toInstant(rs.getTimestamp(21))),
                toOffset(toInstant(rs.getTimestamp(22))),
                rs.getLong(23));
    }

    private static TeachingScheduleRowDto toTeachingScheduleRowDto(LessonLogEntryDto e) {
        String resolvedTitle = !e.lessonTitle().isBlank()
                ? e.lessonTitle()
                : (blankToNull(e.plannedTitle()) != null ? e.plannedTitle() : Objects.toString(e.suggestedTitle(), ""));
        Long teacherId = e.actualTeacherId() != null ? e.actualTeacherId() : e.scheduledTeacherId();
        String teacherName = e.actualTeacherName() != null
                ? e.actualTeacherName()
                : Objects.toString(e.scheduledTeacherName(), "");
        return new TeachingScheduleRowDto(
                e.id(),
                e.weekId(),
                e.weekNumber(),
                e.dayOfWeek(),
                e.dayLabel(),
                e.lessonDate(),
                e.session(),
                e.sessionLabel(),
                e.periodNo(),
                e.timeRange(),
                e.classId(),
                e.className(),
                e.roomName(),
                e.subjectId(),
                e.subjectName(),
                teacherId,
                teacherName,
                e.deliveryType(),
                e.deliveryTypeLabel(),
                e.ppctNumber(),
                resolvedTitle,
                e.teachingAids(),
                e.signed(),
                e.status(),
                e.statusLabel(),
                e.canEdit(),
                e.version());
    }

    private static TeachingPlanEntryDto toTeachingPlanEntryDto(LessonLogEntryDto e) {
        String resolvedPlan = blankToNull(e.plannedTitle()) != null ? e.plannedTitle() : e.suggestedTitle();
        return new TeachingPlanEntryDto(
                e.id(), e.weekId(), e.weekNumber(), e.weekStatus(), e.weekStatusLabel(),
                e.lessonDate(), e.dayOfWeek(), e.dayLabel(),
                e.session(), e.sessionLabel(), e.periodNo(), e.timeRange(),
                e.classId(), e.className(), e.grade(),
                e.subjectId(), e.subjectName(), e.kind(), e.kindLabel(),
                e.lessonMode(), e.lessonModeLabel(),
                e.roomId(), e.roomName(),
                e.ppctLessonNo(), e.suggestedPpctNo(), e.suggestedTitle(),
                resolvedPlan, e.teachingAids(), e.lessonTitle(),
                e.status(), e.statusLabel(), e.canEdit(), e.version());
    }

    private static String blankToNull(String raw) {
        return raw == null || raw.isBlank() ? null : raw.trim();
    }

    private static String limitStr(String value, int maxLen) {
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }

    private static double percent(int part, int total) {
        if (total <= 0) {
            return 0.0;
        }
        return BigDecimal.valueOf(part * 100.0 / total)
                .setScale(1, RoundingMode.HALF_UP)
                .doubleValue();
    }

    private void recordAudit(UserPrincipal p, String action, String resourceId) {
        audit.record(p.getId().toString(), "USER", action, "LESSON_LOG", resourceId, null, null, null, "SUCCESS");
    }
}
