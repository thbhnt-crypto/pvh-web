package vn.edu.thptphanvanhon.backend.modules.parentmeeting;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.notification.dto.MultichannelNotificationDtos.DispatchResultDto;
import vn.edu.thptphanvanhon.backend.modules.notification.service.MultichannelNotificationService;
import vn.edu.thptphanvanhon.backend.modules.parentmeeting.ParentMeetingDtos.*;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Time;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class ParentMeetingService {
    private static final DateTimeFormatter VN_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final Set<String> VALID_PHASES = Set.of("START_OF_YEAR", "MID_TERM_1", "END_TERM_1", "END_OF_YEAR", "SPECIAL");
    private static final Set<String> VALID_RSVP = Set.of("ATTENDING", "NOT_ATTENDING", "DELEGATED");
    private static final Set<String> VALID_ATTENDANCE = Set.of("PENDING", "PRESENT", "ABSENT", "EXCUSED");

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final AcademicAccess access;
    private final AuditService audit;
    private final MultichannelNotificationService notifications;

    public ParentMeetingService(
            JdbcTemplate jdbc,
            NamedParameterJdbcTemplate namedJdbc,
            AcademicAccess access,
            AuditService audit,
            MultichannelNotificationService notifications) {
        this.jdbc = jdbc;
        this.namedJdbc = namedJdbc;
        this.access = access;
        this.audit = audit;
        this.notifications = notifications;
    }

    public record PagedMeetings(ParentMeetingListData data, PageMeta meta) {}

    public PagedMeetings listMeetings(
            Long yearId, Long classId, String phase, String status, int page, int size, UserPrincipal p) {
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Tham số phân trang không hợp lệ.");
        }
        Long resolvedYearId = yearId != null ? yearId : findCurrentAcademicYearId();
        boolean schoolWide = isSchoolMeetingManager(p);
        Set<Long> personalStudents = access.personalStudents(p);
        Set<Long> allowedClasses = new HashSet<>();
        if (!schoolWide) {
            allowedClasses.addAll(findHomeroomClassIds(p));
            if (!personalStudents.isEmpty()) {
                MapSqlParameterSource sp = new MapSqlParameterSource("stuIds", personalStudents);
                allowedClasses.addAll(namedJdbc.queryForList(
                        "SELECT DISTINCT class_id FROM enrollments WHERE student_id IN (:stuIds) AND status = 'STUDYING'",
                        sp, Long.class));
            }
            if (allowedClasses.isEmpty()) {
                throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                        "Bạn không có quyền xem danh sách buổi họp phụ huynh.");
            }
        }

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (resolvedYearId != null) {
            where.append(" AND pm.academic_year_id = :yearId ");
            params.addValue("yearId", resolvedYearId);
        }
        if (!schoolWide) {
            where.append(" AND pm.class_id IN (:allowedClasses) ");
            params.addValue("allowedClasses", allowedClasses);
        }
        if (classId != null) {
            if (!schoolWide && !allowedClasses.contains(classId)) {
                throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                        "Bạn không có quyền xem buổi họp phụ huynh của lớp này.");
            }
            where.append(" AND pm.class_id = :classId ");
            params.addValue("classId", classId);
        }
        if (notBlank(phase)) {
            where.append(" AND pm.phase = :phase ");
            params.addValue("phase", phase.trim().toUpperCase(Locale.ROOT));
        }
        if (notBlank(status)) {
            where.append(" AND pm.status = :status ");
            params.addValue("status", status.trim().toUpperCase(Locale.ROOT));
        }

        Map<String, Object> sumRow = namedJdbc.queryForMap("""
                SELECT count(*) AS total_cnt,
                       count(*) FILTER (WHERE pm.status = 'SCHEDULED') AS sched_cnt,
                       count(*) FILTER (WHERE pm.status = 'COMPLETED') AS comp_cnt,
                       COALESCE(avg(
                           CASE WHEN pm.status = 'COMPLETED'
                                AND (SELECT count(*) FROM parent_meeting_participants pp WHERE pp.meeting_id = pm.id) > 0
                           THEN (SELECT count(*) FILTER (WHERE pp.attendance_status = 'PRESENT') * 100.0
                                 / count(*) FROM parent_meeting_participants pp WHERE pp.meeting_id = pm.id)
                           END
                       ), 0) AS avg_att_rate
                FROM parent_meetings pm
                """ + where, params);
        long total = ((Number) sumRow.get("total_cnt")).longValue();
        double avgRate = Math.round(((Number) sumRow.get("avg_att_rate")).doubleValue() * 10.0) / 10.0;
        ParentMeetingSummaryDto summary = new ParentMeetingSummaryDto(
                total,
                ((Number) sumRow.get("sched_cnt")).longValue(),
                ((Number) sumRow.get("comp_cnt")).longValue(),
                avgRate);

        params.addValue("viewerStuIds", personalStudents.isEmpty() ? List.of(-1L) : personalStudents);
        params.addValue("limit", size);
        params.addValue("offset", (long) (page - 1) * size);
        List<ParentMeetingDto> items = namedJdbc.query("""
                SELECT pm.*, c.name AS class_name, ht.full_name AS hr_name,
                       (SELECT count(*) FROM parent_meeting_participants pp WHERE pp.meeting_id = pm.id) AS invited_cnt,
                       (SELECT count(*) FROM parent_meeting_participants pp WHERE pp.meeting_id = pm.id AND pp.rsvp_status IN ('ATTENDING', 'DELEGATED')) AS rsvp_yes_cnt,
                       (SELECT count(*) FROM parent_meeting_participants pp WHERE pp.meeting_id = pm.id AND pp.attendance_status = 'PRESENT') AS att_cnt,
                       (SELECT pp.rsvp_status FROM parent_meeting_participants pp WHERE pp.meeting_id = pm.id AND pp.student_id IN (:viewerStuIds) ORDER BY pp.id ASC LIMIT 1) AS my_rsvp
                FROM parent_meetings pm
                JOIN classes c ON c.id = pm.class_id
                LEFT JOIN users ht ON ht.id = c.homeroom_teacher_id
                """ + where + " ORDER BY pm.meeting_date DESC, pm.id DESC LIMIT :limit OFFSET :offset",
                params, (rs, i) -> mapMeeting(rs, List.of()));

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new PagedMeetings(new ParentMeetingListData(items, summary), new PageMeta(page, size, total, totalPages));
    }

    public ParentMeetingDto getMeetingDetail(Long id, UserPrincipal p) {
        ParentMeetingDto base = loadMeetingBase(id, p);
        boolean canManage = canManageClassMeeting(base.classId(), p);
        Set<Long> personalStudents = access.personalStudents(p);
        if (!canManage && !hasStudentInMeeting(id, personalStudents)) {
            throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                    "Bạn không có quyền xem chi tiết buổi họp phụ huynh này.");
        }
        List<MeetingParticipantDto> participants = loadParticipants(id, canManage ? null : personalStudents);
        return withParticipants(base, participants);
    }

    @Transactional
    public ParentMeetingDto createMeeting(CreateParentMeetingRequest req, UserPrincipal p) {
        if (req == null || req.classId() == null || !notBlank(req.phase()) || !notBlank(req.title())
                || req.meetingDate() == null || req.startTime() == null || req.endTime() == null
                || !notBlank(req.location()) || req.endTime().isBefore(req.startTime())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PARENT_MEETING",
                    "Vui lòng nhập đầy đủ lớp, đợt họp, tiêu đề, ngày, khung giờ hợp lệ và địa điểm.");
        }
        if (!canManageClassMeeting(req.classId(), p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                    "Chỉ GVCN đúng lớp, Giáo vụ hoặc Ban Giám hiệu mới được tạo lịch họp phụ huynh.");
        }
        String phase = req.phase().trim().toUpperCase(Locale.ROOT);
        if (!VALID_PHASES.contains(phase)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PARENT_MEETING", "Đợt họp phụ huynh không hợp lệ: " + phase);
        }
        List<Map<String, Object>> cls = jdbc.queryForList(
                "SELECT id, academic_year_id FROM classes WHERE id = ?", req.classId());
        if (cls.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "CLASS_NOT_FOUND", "Không tìm thấy lớp học.");
        }
        Long yearId = req.yearId() != null ? req.yearId() : ((Number) cls.getFirst().get("academic_year_id")).longValue();

        Long id = jdbc.queryForObject("""
                INSERT INTO parent_meetings (
                    academic_year_id, class_id, phase, title, meeting_date, start_time, end_time,
                    location, agenda, status, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?)
                RETURNING id
                """, Long.class,
                yearId, req.classId(), phase, limit(req.title().trim(), 250),
                req.meetingDate(), Time.valueOf(req.startTime()), Time.valueOf(req.endTime()),
                limit(req.location().trim(), 200), trimToNull(req.agenda(), 2000), p.getId());

        // Tự động tạo danh sách tham dự cho toàn bộ học sinh đang học trong lớp
        jdbc.update("""
                INSERT INTO parent_meeting_participants (meeting_id, student_id, guardian_user_id)
                SELECT ?, e.student_id,
                       (SELECT g.user_id FROM guardian_student_links gsl
                        JOIN guardians g ON g.id = gsl.guardian_id
                        WHERE gsl.student_id = e.student_id AND gsl.status = 'VERIFIED'
                        ORDER BY gsl.id ASC LIMIT 1)
                FROM enrollments e
                WHERE e.class_id = ? AND e.status = 'STUDYING'
                ORDER BY e.student_id
                ON CONFLICT (meeting_id, student_id) DO NOTHING
                """, id, req.classId());

        audit.record(p.getId().toString(), "USER", "PARENT_MEETING_CREATED", "PARENT_MEETING",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getMeetingDetail(id, p);
    }

    @Transactional
    public SendInvitationsResultDto sendInvitations(Long meetingId, UserPrincipal p) {
        ParentMeetingDto meeting = loadMeetingBase(meetingId, p);
        if (!canManageClassMeeting(meeting.classId(), p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                    "Chỉ GVCN đúng lớp, Giáo vụ hoặc Ban Giám hiệu mới được gửi giấy mời họp phụ huynh.");
        }
        List<Long> studentIds = jdbc.queryForList(
                "SELECT student_id FROM parent_meeting_participants WHERE meeting_id = ? ORDER BY student_id",
                Long.class, meetingId);
        int created = 0;
        int skippedDup = 0;
        String title = "Giấy mời họp phụ huynh lớp " + meeting.className() + " — " + meeting.title();
        String body = "Kính mời Quý phụ huynh lớp " + meeting.className() + " tham dự buổi họp: " + meeting.title()
                + " vào lúc " + meeting.startTime().format(TIME_FMT) + "–" + meeting.endTime().format(TIME_FMT)
                + " ngày " + meeting.meetingDate().format(VN_DATE) + " tại " + meeting.location()
                + ". Quý phụ huynh vui lòng xác nhận tham dự trực tuyến trên Cổng nội bộ.";
        for (Long stuId : studentIds) {
            DispatchResultDto r = notifications.dispatchParentEvent(
                    "SCHOOL_NOTICE",
                    "PARENT_MEETING:" + meetingId + ":S:" + stuId,
                    stuId,
                    title,
                    body,
                    "/portal/hop-phu-huynh");
            created += r.createdCount();
            skippedDup += r.skippedDuplicateCount();
        }
        Instant now = Instant.now();
        jdbc.update("""
                UPDATE parent_meetings
                SET invitations_sent_at = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, Timestamp.from(now), meetingId);
        audit.record(p.getId().toString(), "USER", "PARENT_MEETING_INVITATIONS_SENT", "PARENT_MEETING",
                String.valueOf(meetingId), null, null, null, "SUCCESS");
        return new SendInvitationsResultDto(meetingId, studentIds.size(), created, skippedDup, now);
    }

    @Transactional
    public MeetingParticipantDto submitRsvp(Long meetingId, SubmitRsvpRequest req, UserPrincipal p) {
        if (!access.role(p, "guardian")) {
            throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                    "Chỉ phụ huynh đã xác minh mới có thể xác nhận tham dự họp phụ huynh.");
        }
        if (req == null || !notBlank(req.rsvpStatus())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_RSVP", "Vui lòng chọn trạng thái xác nhận tham dự.");
        }
        String rsvp = req.rsvpStatus().trim().toUpperCase(Locale.ROOT);
        if (!VALID_RSVP.contains(rsvp)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_RSVP", "Trạng thái xác nhận không hợp lệ: " + rsvp);
        }
        Set<Long> myStudents = access.personalStudents(p);
        if (myStudents.isEmpty()) {
            throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                    "Tài khoản phụ huynh chưa có liên kết học sinh đã xác minh.");
        }
        Long targetStuId = req.studentId();
        if (targetStuId == null) {
            MapSqlParameterSource sp = new MapSqlParameterSource("meetingId", meetingId).addValue("stuIds", myStudents);
            List<Long> matched = namedJdbc.queryForList(
                    "SELECT student_id FROM parent_meeting_participants WHERE meeting_id = :meetingId AND student_id IN (:stuIds) ORDER BY id ASC LIMIT 1",
                    sp, Long.class);
            if (matched.isEmpty()) {
                throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                        "Con của bạn không thuộc lớp tổ chức buổi họp này.");
            }
            targetStuId = matched.getFirst();
        } else if (!myStudents.contains(targetStuId)) {
            throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                    "Bạn không có quyền xác nhận tham dự thay học sinh không phải con mình.");
        }

        int updated = jdbc.update("""
                UPDATE parent_meeting_participants
                SET guardian_user_id = ?, rsvp_status = ?, rsvp_note = ?, rsvp_at = CURRENT_TIMESTAMP
                WHERE meeting_id = ? AND student_id = ?
                """, p.getId(), rsvp, trimToNull(req.note(), 500), meetingId, targetStuId);
        if (updated == 0) {
            throw new AppException(HttpStatus.NOT_FOUND, "PARTICIPANT_NOT_FOUND",
                    "Không tìm thấy học sinh trong danh sách buổi họp này.");
        }
        return loadParticipants(meetingId, Set.of(targetStuId)).getFirst();
    }

    @Transactional
    public ParentMeetingDto saveAttendance(Long meetingId, UpdateAttendanceRequest req, UserPrincipal p) {
        ParentMeetingDto cur = loadMeetingBase(meetingId, p);
        if (!canManageClassMeeting(cur.classId(), p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                    "Chỉ GVCN đúng lớp hoặc Ban Giám hiệu mới được điểm danh họp phụ huynh.");
        }
        if (req == null || req.items() == null || req.items().isEmpty()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ATTENDANCE", "Danh sách điểm danh không được trống.");
        }
        if (req.version() != null && !req.version().equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Buổi họp đã bị cập nhật ở phiên khác. Vui lòng tải lại.");
        }
        for (AttendanceUpdateItem item : req.items()) {
            if (item == null || item.studentId() == null || !notBlank(item.attendanceStatus())) continue;
            String st = item.attendanceStatus().trim().toUpperCase(Locale.ROOT);
            if (!VALID_ATTENDANCE.contains(st)) {
                throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ATTENDANCE", "Trạng thái điểm danh không hợp lệ: " + st);
            }
            jdbc.update("""
                    UPDATE parent_meeting_participants
                    SET attendance_status = ?, attendee_name = ?, attendance_note = ?
                    WHERE meeting_id = ? AND student_id = ?
                    """, st, trimToNull(item.attendeeName(), 128), trimToNull(item.note(), 500), meetingId, item.studentId());
        }
        int bumped = jdbc.update("""
                UPDATE parent_meetings
                SET version = version + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND version = ?
                """, meetingId, cur.version());
        if (bumped == 0) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Buổi họp đã bị thay đổi đồng thời.");
        }
        audit.record(p.getId().toString(), "USER", "PARENT_MEETING_ATTENDANCE_SAVED", "PARENT_MEETING",
                String.valueOf(meetingId), null, null, null, "SUCCESS");
        return getMeetingDetail(meetingId, p);
    }

    @Transactional
    public ParentMeetingDto saveMinutes(Long meetingId, SaveMinutesRequest req, UserPrincipal p) {
        ParentMeetingDto cur = loadMeetingBase(meetingId, p);
        if (!canManageClassMeeting(cur.classId(), p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "PARENT_MEETING_FORBIDDEN",
                    "Chỉ GVCN đúng lớp hoặc Ban Giám hiệu mới được lưu biên bản họp phụ huynh.");
        }
        if (req == null || !notBlank(req.minutes())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_MINUTES", "Nội dung biên bản họp không được để trống.");
        }
        if (req.version() != null && !req.version().equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Buổi họp đã bị cập nhật ở phiên khác. Vui lòng tải lại.");
        }
        String nextStatus = notBlank(req.status()) ? req.status().trim().toUpperCase(Locale.ROOT) : "COMPLETED";
        if (!Set.of("SCHEDULED", "COMPLETED", "CANCELLED").contains(nextStatus)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PARENT_MEETING", "Trạng thái buổi họp không hợp lệ.");
        }
        int bumped = jdbc.update("""
                UPDATE parent_meetings
                SET minutes = ?, status = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND version = ?
                """, req.minutes().trim(), nextStatus, meetingId, cur.version());
        if (bumped == 0) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Buổi họp đã bị thay đổi đồng thời.");
        }
        audit.record(p.getId().toString(), "USER", "PARENT_MEETING_MINUTES_SAVED", "PARENT_MEETING",
                String.valueOf(meetingId), null, null, null, "SUCCESS");
        return getMeetingDetail(meetingId, p);
    }

    private ParentMeetingDto loadMeetingBase(Long id, UserPrincipal p) {
        Set<Long> personal = access.personalStudents(p);
        MapSqlParameterSource params = new MapSqlParameterSource("id", id)
                .addValue("viewerStuIds", personal.isEmpty() ? List.of(-1L) : personal);
        List<ParentMeetingDto> rows = namedJdbc.query("""
                SELECT pm.*, c.name AS class_name, ht.full_name AS hr_name,
                       (SELECT count(*) FROM parent_meeting_participants pp WHERE pp.meeting_id = pm.id) AS invited_cnt,
                       (SELECT count(*) FROM parent_meeting_participants pp WHERE pp.meeting_id = pm.id AND pp.rsvp_status IN ('ATTENDING', 'DELEGATED')) AS rsvp_yes_cnt,
                       (SELECT count(*) FROM parent_meeting_participants pp WHERE pp.meeting_id = pm.id AND pp.attendance_status = 'PRESENT') AS att_cnt,
                       (SELECT pp.rsvp_status FROM parent_meeting_participants pp WHERE pp.meeting_id = pm.id AND pp.student_id IN (:viewerStuIds) ORDER BY pp.id ASC LIMIT 1) AS my_rsvp
                FROM parent_meetings pm
                JOIN classes c ON c.id = pm.class_id
                LEFT JOIN users ht ON ht.id = c.homeroom_teacher_id
                WHERE pm.id = :id
                """, params, (rs, i) -> mapMeeting(rs, List.of()));
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "PARENT_MEETING_NOT_FOUND", "Không tìm thấy buổi họp phụ huynh.");
        }
        return rows.getFirst();
    }

    private List<MeetingParticipantDto> loadParticipants(Long meetingId, Set<Long> onlyStudents) {
        MapSqlParameterSource params = new MapSqlParameterSource("meetingId", meetingId);
        String stuFilter = "";
        if (onlyStudents != null && !onlyStudents.isEmpty()) {
            stuFilter = " AND pp.student_id IN (:stuIds) ";
            params.addValue("stuIds", onlyStudents);
        }
        return namedJdbc.query("""
                SELECT pp.*, st.student_code, su.full_name AS student_name, gu.full_name AS guardian_name
                FROM parent_meeting_participants pp
                JOIN students st ON st.id = pp.student_id
                JOIN users su ON su.id = st.id
                LEFT JOIN users gu ON gu.id = pp.guardian_user_id
                WHERE pp.meeting_id = :meetingId
                """ + stuFilter + " ORDER BY st.student_code ASC",
                params, (rs, i) -> {
                    String rsvp = rs.getString("rsvp_status");
                    String att = rs.getString("attendance_status");
                    return new MeetingParticipantDto(
                            rs.getLong("id"),
                            rs.getLong("student_id"),
                            rs.getString("student_code"),
                            rs.getString("student_name"),
                            rs.getObject("guardian_user_id") == null ? null : rs.getLong("guardian_user_id"),
                            rs.getString("guardian_name"),
                            rsvp,
                            rsvpStatusLabel(rsvp),
                            rs.getString("rsvp_note"),
                            toInstant(rs.getTimestamp("rsvp_at")),
                            att,
                            attendanceStatusLabel(att),
                            rs.getString("attendee_name"),
                            rs.getString("attendance_note"));
                });
    }

    private boolean hasStudentInMeeting(Long meetingId, Set<Long> personalStudents) {
        if (personalStudents.isEmpty()) return false;
        MapSqlParameterSource sp = new MapSqlParameterSource("meetingId", meetingId).addValue("stuIds", personalStudents);
        Long cnt = namedJdbc.queryForObject(
                "SELECT count(*) FROM parent_meeting_participants WHERE meeting_id = :meetingId AND student_id IN (:stuIds)",
                sp, Long.class);
        return cnt != null && cnt > 0;
    }

    private boolean isSchoolMeetingManager(UserPrincipal p) {
        return access.global(p, "principal", "giao_vu");
    }

    private boolean canManageClassMeeting(Long classId, UserPrincipal p) {
        return isSchoolMeetingManager(p) || access.homeroom(p, classId);
    }

    private List<Long> findHomeroomClassIds(UserPrincipal p) {
        if (!access.role(p, "gv_chunhiem")) return List.of();
        return jdbc.queryForList("SELECT id FROM classes WHERE homeroom_teacher_id = ?", Long.class, p.getId());
    }

    private Long findCurrentAcademicYearId() {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM academic_years WHERE is_current = TRUE ORDER BY id DESC LIMIT 1", Long.class);
        if (!ids.isEmpty()) return ids.getFirst();
        ids = jdbc.queryForList("SELECT id FROM academic_years ORDER BY start_date DESC LIMIT 1", Long.class);
        return ids.isEmpty() ? null : ids.getFirst();
    }

    private static ParentMeetingDto mapMeeting(ResultSet rs, List<MeetingParticipantDto> participants) throws SQLException {
        String ph = rs.getString("phase");
        String st = rs.getString("status");
        String minutes = rs.getString("minutes");
        String myRsvp = rs.getString("my_rsvp");
        return new ParentMeetingDto(
                rs.getLong("id"),
                rs.getLong("academic_year_id"),
                rs.getLong("class_id"),
                rs.getString("class_name"),
                rs.getString("hr_name"),
                ph,
                phaseLabel(ph),
                rs.getString("title"),
                toLocalDate(rs.getDate("meeting_date")),
                toLocalTime(rs.getTime("start_time")),
                toLocalTime(rs.getTime("end_time")),
                rs.getString("location"),
                rs.getString("agenda"),
                minutes,
                st,
                meetingStatusLabel(st),
                rs.getLong("invited_cnt"),
                rs.getLong("rsvp_yes_cnt"),
                rs.getLong("att_cnt"),
                notBlank(minutes),
                myRsvp,
                myRsvp == null ? null : rsvpStatusLabel(myRsvp),
                toInstant(rs.getTimestamp("invitations_sent_at")),
                rs.getLong("version"),
                participants);
    }

    private static ParentMeetingDto withParticipants(ParentMeetingDto b, List<MeetingParticipantDto> parts) {
        return new ParentMeetingDto(
                b.id(), b.yearId(), b.classId(), b.className(), b.homeroomTeacherName(),
                b.phase(), b.phaseLabel(), b.title(), b.meetingDate(), b.startTime(), b.endTime(),
                b.location(), b.agenda(), b.minutes(), b.status(), b.statusLabel(),
                b.invitedCount(), b.rsvpYesCount(), b.attendedCount(), b.hasMinutes(),
                b.myRsvpStatus(), b.myRsvpStatusLabel(), b.invitationsSentAt(), b.version(), parts);
    }

    public static String phaseLabel(String ph) {
        if (ph == null) return "";
        return switch (ph) {
            case "START_OF_YEAR" -> "Họp đầu năm học";
            case "MID_TERM_1" -> "Họp giữa Học kỳ I";
            case "END_TERM_1" -> "Họp cuối Học kỳ I";
            case "END_OF_YEAR" -> "Họp tổng kết năm học";
            case "SPECIAL" -> "Họp chuyên đề / đột xuất";
            default -> ph;
        };
    }

    public static String meetingStatusLabel(String st) {
        if (st == null) return "";
        return switch (st) {
            case "SCHEDULED" -> "Đã lên lịch";
            case "COMPLETED" -> "Đã hoàn thành";
            case "CANCELLED" -> "Đã hủy";
            default -> st;
        };
    }

    public static String rsvpStatusLabel(String r) {
        if (r == null) return "";
        return switch (r) {
            case "PENDING" -> "Chưa phản hồi";
            case "ATTENDING" -> "Sẽ tham dự";
            case "NOT_ATTENDING" -> "Xin vắng";
            case "DELEGATED" -> "Ủy quyền người thân dự";
            default -> r;
        };
    }

    public static String attendanceStatusLabel(String a) {
        if (a == null) return "";
        return switch (a) {
            case "PENDING" -> "Chưa điểm danh";
            case "PRESENT" -> "Có mặt";
            case "ABSENT" -> "Vắng mặt";
            case "EXCUSED" -> "Vắng có phép";
            default -> a;
        };
    }

    private static boolean notBlank(String s) { return s != null && !s.trim().isEmpty(); }
    private static String trimToNull(String s, int maxLen) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : (t.length() <= maxLen ? t : t.substring(0, maxLen));
    }
    private static String limit(String s, int maxLen) { return s.length() <= maxLen ? s : s.substring(0, maxLen); }
    private static LocalDate toLocalDate(Date d) { return d == null ? null : d.toLocalDate(); }
    private static LocalTime toLocalTime(Time t) { return t == null ? null : t.toLocalTime(); }
    private static Instant toInstant(Timestamp ts) { return ts == null ? null : ts.toInstant(); }
}
