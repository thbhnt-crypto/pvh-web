package vn.edu.thptphanvanhon.backend.modules.staffleave;

import org.springframework.dao.DataIntegrityViolationException;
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
import vn.edu.thptphanvanhon.backend.modules.staffleave.StaffLeaveDtos.*;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class StaffLeaveService {
    private static final Set<String> VALID_LEAVE_TYPES = Set.of("SICK", "PERSONAL", "OFFICIAL_DUTY", "MATERNITY", "OTHER");
    private static final Set<String> VALID_LEAVE_SESSIONS = Set.of("MORNING", "AFTERNOON", "ALL_DAY");

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final AcademicAccess access;
    private final AuditService audit;

    public StaffLeaveService(
            JdbcTemplate jdbc,
            NamedParameterJdbcTemplate namedJdbc,
            AcademicAccess access,
            AuditService audit) {
        this.jdbc = jdbc;
        this.namedJdbc = namedJdbc;
        this.access = access;
        this.audit = audit;
    }

    public record PagedLeaves(StaffLeaveListData data, PageMeta meta) {}

    public PagedLeaves listLeaves(
            String status, String departmentId, Boolean mine, int page, int size, UserPrincipal p) {
        requireStaffOrTeacher(p);
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Tham số phân trang không hợp lệ.");
        }
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource();

        boolean schoolWide = isSchoolLeaveManager(p);
        List<String> leaderDepts = findLeaderDepartmentIds(p);
        if (Boolean.TRUE.equals(mine)) {
            where.append(" AND sl.teacher_id = :viewerId ");
            params.addValue("viewerId", p.getId());
        } else if (!schoolWide) {
            if (!leaderDepts.isEmpty()) {
                where.append(" AND (sl.teacher_id = :viewerId OR sl.department_id IN (:leaderDepts)) ");
                params.addValue("viewerId", p.getId());
                params.addValue("leaderDepts", leaderDepts);
            } else {
                where.append(" AND sl.teacher_id = :viewerId ");
                params.addValue("viewerId", p.getId());
            }
        }
        if (notBlank(status)) {
            where.append(" AND sl.status = :status ");
            params.addValue("status", status.trim().toUpperCase(Locale.ROOT));
        }
        if (notBlank(departmentId)) {
            where.append(" AND sl.department_id = :departmentId ");
            params.addValue("departmentId", departmentId.trim());
        }

        Map<String, Object> sumRow = namedJdbc.queryForMap("""
                SELECT count(*) AS total_cnt,
                       count(*) FILTER (WHERE sl.status = 'PENDING') AS pending_cnt,
                       count(*) FILTER (WHERE sl.status = 'APPROVED') AS approved_cnt,
                       count(*) FILTER (WHERE sl.status = 'REJECTED') AS rejected_cnt,
                       COALESCE(sum((SELECT count(*) FROM staff_substitutions sub WHERE sub.leave_request_id = sl.id AND sub.status = 'ASSIGNED')), 0) AS sub_cnt
                FROM staff_leave_requests sl
                """ + where, params);
        long total = ((Number) sumRow.get("total_cnt")).longValue();
        StaffLeaveSummaryDto summary = new StaffLeaveSummaryDto(
                total,
                ((Number) sumRow.get("pending_cnt")).longValue(),
                ((Number) sumRow.get("approved_cnt")).longValue(),
                ((Number) sumRow.get("rejected_cnt")).longValue(),
                ((Number) sumRow.get("sub_cnt")).longValue());

        params.addValue("limit", size);
        params.addValue("offset", (long) (page - 1) * size);
        List<StaffLeaveDto> items = namedJdbc.query("""
                SELECT sl.*, tu.full_name AS teacher_name, d.name AS department_name,
                       ru.full_name AS reviewer_name,
                       (SELECT count(*) FROM staff_substitutions sub WHERE sub.leave_request_id = sl.id AND sub.status = 'ASSIGNED') AS sub_cnt
                FROM staff_leave_requests sl
                JOIN users tu ON tu.id = sl.teacher_id
                LEFT JOIN departments d ON d.id = sl.department_id
                LEFT JOIN users ru ON ru.id = sl.reviewer_id
                """ + where + " ORDER BY sl.from_date DESC, sl.id DESC LIMIT :limit OFFSET :offset",
                params, (rs, i) -> mapLeave(rs, List.of()));

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new PagedLeaves(new StaffLeaveListData(items, summary), new PageMeta(page, size, total, totalPages));
    }

    public StaffLeaveDto getLeaveDetail(Long id, UserPrincipal p) {
        requireStaffOrTeacher(p);
        StaffLeaveDto base = loadLeaveWithSubs(id);
        if (!isSchoolLeaveManager(p) && !base.teacherId().equals(p.getId())) {
            List<String> leaderDepts = findLeaderDepartmentIds(p);
            if (base.departmentId() == null || !leaderDepts.contains(base.departmentId())) {
                throw new AppException(HttpStatus.FORBIDDEN, "STAFF_LEAVE_FORBIDDEN",
                        "Bạn không có quyền xem đơn nghỉ phép này.");
            }
        }
        return base;
    }

    @Transactional
    public StaffLeaveDto createLeave(CreateStaffLeaveRequest req, UserPrincipal p) {
        requireStaffOrTeacher(p);
        if (req == null || !notBlank(req.leaveType()) || req.fromDate() == null || req.toDate() == null
                || req.toDate().isBefore(req.fromDate()) || !notBlank(req.reason())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_STAFF_LEAVE",
                    "Vui lòng nhập loại nghỉ phép, ngày bắt đầu <= ngày kết thúc và lý do nghỉ.");
        }
        String type = req.leaveType().trim().toUpperCase(Locale.ROOT);
        if (!VALID_LEAVE_TYPES.contains(type)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_STAFF_LEAVE", "Loại nghỉ phép không hợp lệ: " + type);
        }
        String session = notBlank(req.session()) ? req.session().trim().toUpperCase(Locale.ROOT) : "ALL_DAY";
        if (!VALID_LEAVE_SESSIONS.contains(session)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_STAFF_LEAVE", "Buổi nghỉ phải là MORNING, AFTERNOON hoặc ALL_DAY.");
        }
        String deptId = findUserDepartmentId(p.getId());

        Long id = jdbc.queryForObject("""
                INSERT INTO staff_leave_requests (
                    teacher_id, department_id, leave_type, from_date, to_date, session, reason, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')
                RETURNING id
                """, Long.class,
                p.getId(), deptId, type, req.fromDate(), req.toDate(), session, limit(req.reason().trim(), 1000));

        audit.record(p.getId().toString(), "USER", "STAFF_LEAVE_CREATED", "STAFF_LEAVE_REQUEST",
                String.valueOf(id), null, null, null, "SUCCESS");
        return loadLeaveWithSubs(id);
    }

    @Transactional
    public StaffLeaveDto reviewLeave(Long id, ReviewStaffLeaveRequest req, UserPrincipal p) {
        // Duyệt 1 bước: chỉ Phó Hiệu trưởng / Hiệu trưởng; Tổ trưởng chuyên môn chỉ xem -> chặn 403!
        if (!access.global(p, "principal")) {
            throw new AppException(HttpStatus.FORBIDDEN, "STAFF_LEAVE_APPROVAL_FORBIDDEN",
                    "Chỉ Hiệu trưởng hoặc Phó Hiệu trưởng mới có quyền duyệt/từ chối đơn nghỉ phép giáo viên (Tổ trưởng chỉ xem).");
        }
        StaffLeaveDto cur = loadLeaveWithSubs(id);
        if (req == null || !notBlank(req.decision())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_STAFF_LEAVE", "Cần chọn quyết định APPROVED hoặc REJECTED.");
        }
        String decision = req.decision().trim().toUpperCase(Locale.ROOT);
        if (!Set.of("APPROVED", "REJECTED").contains(decision)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_STAFF_LEAVE", "Quyết định chỉ chấp nhận APPROVED hoặc REJECTED.");
        }
        if (req.version() != null && !req.version().equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Đơn nghỉ phép đã được cập nhật ở phiên khác. Vui lòng tải lại.");
        }
        int updated = jdbc.update("""
                UPDATE staff_leave_requests
                SET status = ?, reviewer_id = ?, review_note = ?, reviewed_at = CURRENT_TIMESTAMP,
                    version = version + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND version = ?
                """, decision, p.getId(), trimToNull(req.reviewNote(), 500), id, cur.version());
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Đơn nghỉ phép đã thay đổi đồng thời.");
        }

        audit.record(p.getId().toString(), "USER", "STAFF_LEAVE_REVIEWED", "STAFF_LEAVE_REQUEST",
                String.valueOf(id), null, null, "{\"decision\":\"" + decision + "\"}", "SUCCESS");
        return loadLeaveWithSubs(id);
    }

    public List<ImpactedLessonSuggestionDto> suggestSubstitutes(Long leaveId, UserPrincipal p) {
        requireSchoolLeaveManager(p);
        StaffLeaveDto leave = loadLeaveWithSubs(leaveId);
        Map<String, StaffSubstitutionDto> assignedMap = new HashMap<>();
        for (StaffSubstitutionDto sub : leave.substitutions()) {
            if ("ASSIGNED".equals(sub.status())) {
                assignedMap.put(slotKey(sub.lessonDate(), sub.session(), sub.periodNo(), sub.classId()), sub);
            }
        }

        List<String> targetSessions = "ALL_DAY".equals(leave.session())
                ? List.of("MORNING", "AFTERNOON")
                : List.of(leave.session());

        List<ImpactedLessonSuggestionDto> results = new ArrayList<>();
        for (LocalDate d = leave.fromDate(); !d.isAfter(leave.toDate()); d = d.plusDays(1)) {
            int dow = d.getDayOfWeek().getValue();
            if (dow > 6) continue;
            List<Map<String, Object>> termInfo = jdbc.queryForList("""
                    SELECT tv.id AS version_id, tv.term_id, t.academic_year_id
                    FROM timetable_versions tv
                    JOIN terms t ON t.id = tv.term_id
                    WHERE tv.status = 'PUBLISHED' AND ? BETWEEN t.start_date AND t.end_date
                    ORDER BY tv.id DESC LIMIT 1
                    """, d);
            if (termInfo.isEmpty()) continue;
            Long versionId = ((Number) termInfo.getFirst().get("version_id")).longValue();
            Long termId = ((Number) termInfo.getFirst().get("term_id")).longValue();
            Long yearId = ((Number) termInfo.getFirst().get("academic_year_id")).longValue();

            MapSqlParameterSource slotParams = new MapSqlParameterSource()
                    .addValue("versionId", versionId)
                    .addValue("teacherId", leave.teacherId())
                    .addValue("dow", dow)
                    .addValue("sessions", targetSessions);
            List<Map<String, Object>> slots = namedJdbc.queryForList("""
                    SELECT te.class_id, c.name AS class_name, te.session, te.period_no,
                           te.subject_id, s.name AS subject_name
                    FROM timetable_entries te
                    JOIN classes c ON c.id = te.class_id
                    JOIN subjects s ON s.id = te.subject_id
                    WHERE te.version_id = :versionId
                      AND te.teacher_id = :teacherId
                      AND te.day_of_week = :dow
                      AND te.session IN (:sessions)
                    ORDER BY (te.session = 'MORNING') DESC, te.period_no ASC
                    """, slotParams);

            for (Map<String, Object> slot : slots) {
                Long classId = ((Number) slot.get("class_id")).longValue();
                String className = String.valueOf(slot.get("class_name"));
                String sess = String.valueOf(slot.get("session"));
                int periodNo = ((Number) slot.get("period_no")).intValue();
                String subjectId = String.valueOf(slot.get("subject_id"));
                String subjectName = String.valueOf(slot.get("subject_name"));

                StaffSubstitutionDto existing = assignedMap.get(slotKey(d, sess, periodNo, classId));
                List<SubstituteCandidateDto> candidates = findCandidateTeachers(
                        yearId, termId, versionId, d, dow, sess, periodNo, subjectId, leave.teacherId());
                results.add(new ImpactedLessonSuggestionDto(
                        d, dow, sess, sessionLabel(sess), periodNo, classId, className, subjectId, subjectName,
                        existing != null,
                        existing != null ? existing.substituteTeacherId() : null,
                        existing != null ? existing.substituteTeacherName() : null,
                        candidates));
            }
        }
        return results;
    }

    @Transactional
    public StaffSubstitutionDto assignSubstitution(Long leaveId, AssignSubstitutionRequest req, UserPrincipal p) {
        requireSchoolLeaveManager(p);
        StaffLeaveDto leave = loadLeaveWithSubs(leaveId);
        if (!"APPROVED".equals(leave.status())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "LEAVE_NOT_APPROVED",
                    "Chỉ được phân công dạy thay cho đơn nghỉ phép đã được Ban Giám hiệu duyệt.");
        }
        if (req == null || req.lessonDate() == null || !notBlank(req.session()) || req.periodNo() == null
                || req.classId() == null || !notBlank(req.subjectId()) || req.substituteTeacherId() == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_SUBSTITUTION_DATA",
                    "Vui lòng cung cấp đầy đủ ngày, buổi, tiết, lớp, môn và giáo viên dạy thay.");
        }
        String sess = req.session().trim().toUpperCase(Locale.ROOT);
        if (!Set.of("MORNING", "AFTERNOON").contains(sess) || req.periodNo() < 1 || req.periodNo() > 5) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_SUBSTITUTION_DATA", "Buổi hoặc tiết dạy thay không hợp lệ.");
        }
        if (req.lessonDate().isBefore(leave.fromDate()) || req.lessonDate().isAfter(leave.toDate())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_SUBSTITUTION_DATA",
                    "Ngày dạy thay phải nằm trong khoảng thời gian nghỉ phép của đơn.");
        }
        if (req.substituteTeacherId().equals(leave.teacherId())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_SUBSTITUTE",
                    "Giáo viên dạy thay không thể trùng với giáo viên xin nghỉ.");
        }

        // Kiểm trùng cứng lịch của GV dạy thay (TKB PUBLISHED + teacher_unavailability + staff_substitutions + lesson_logs)
        int dow = req.lessonDate().getDayOfWeek().getValue();
        Long tkbBusy = jdbc.queryForObject("""
                SELECT count(*)
                FROM timetable_entries te
                JOIN timetable_versions tv ON tv.id = te.version_id
                JOIN terms t ON t.id = tv.term_id
                WHERE tv.status = 'PUBLISHED'
                  AND ? BETWEEN t.start_date AND t.end_date
                  AND te.teacher_id = ?
                  AND te.day_of_week = ?
                  AND te.session = ?
                  AND te.period_no = ?
                """, Long.class, req.lessonDate(), req.substituteTeacherId(), dow, sess, req.periodNo());
        if (tkbBusy != null && tkbBusy > 0) {
            throw new AppException(HttpStatus.CONFLICT, "SUBSTITUTE_CONFLICT",
                    "Giáo viên dạy thay đã có tiết dạy theo Thời khóa biểu chính thức vào khung giờ này.");
        }

        Long classSlotBusy = jdbc.queryForObject("""
                SELECT count(*) FROM staff_substitutions
                WHERE class_id = ? AND lesson_date = ? AND session = ? AND period_no = ? AND status = 'ASSIGNED'
                """, Long.class, req.classId(), req.lessonDate(), sess, req.periodNo());
        if (classSlotBusy != null && classSlotBusy > 0) {
            throw new AppException(HttpStatus.CONFLICT, "SUBSTITUTE_CONFLICT",
                    "Tiết học này của lớp đã được phân công giáo viên dạy thay.");
        }

        Long subBusy = jdbc.queryForObject("""
                SELECT count(*) FROM staff_substitutions
                WHERE substitute_teacher_id = ? AND lesson_date = ? AND session = ? AND period_no = ? AND status = 'ASSIGNED'
                """, Long.class, req.substituteTeacherId(), req.lessonDate(), sess, req.periodNo());
        if (subBusy != null && subBusy > 0) {
            throw new AppException(HttpStatus.CONFLICT, "SUBSTITUTE_CONFLICT",
                    "Giáo viên này đã được phân công dạy thay một tiết khác vào cùng thời điểm.");
        }

        Long llBusy = jdbc.queryForObject("""
                SELECT count(*) FROM lesson_logs
                WHERE lesson_date = ? AND session = ? AND period_no = ?
                  AND class_id <> ?
                  AND COALESCE(actual_teacher_id, scheduled_teacher_id) = ?
                """, Long.class, req.lessonDate(), sess, req.periodNo(), req.classId(), req.substituteTeacherId());
        if (llBusy != null && llBusy > 0) {
            throw new AppException(HttpStatus.CONFLICT, "SUBSTITUTE_CONFLICT",
                    "Giáo viên dạy thay đang có tiết dạy khác trên Sổ đầu bài vào cùng khung giờ.");
        }

        String note = notBlank(req.note())
                ? limit(req.note().trim(), 500)
                : ("Dạy thay GV " + leave.teacherName() + " (" + leave.leaveTypeLabel() + ")");

        // Kiểm tra nếu tiết tương ứng trong lesson_logs đã tồn tại -> cập nhật luôn; nếu chưa tồn tại (tiết tương lai) -> LessonLogService sẽ tự áp khi mở sổ!
        List<Map<String, Object>> existingLogs = jdbc.queryForList("""
                SELECT l.id, w.status AS week_status
                FROM lesson_logs l
                JOIN lesson_log_weeks w ON w.id = l.week_id
                WHERE l.class_id = ? AND l.lesson_date = ? AND l.session = ? AND l.period_no = ?
                LIMIT 1
                """, req.classId(), req.lessonDate(), sess, req.periodNo());
        Long lessonLogId = null;
        if (!existingLogs.isEmpty()) {
            lessonLogId = ((Number) existingLogs.getFirst().get("id")).longValue();
            String weekStatus = String.valueOf(existingLogs.getFirst().get("week_status"));
            if (!"APPROVED".equals(weekStatus)) {
                jdbc.update("""
                        UPDATE lesson_logs
                        SET lesson_mode = 'SUBSTITUTE',
                            actual_teacher_id = ?,
                            substitute_reason = ?,
                            version = version + 1,
                            updated_at = CURRENT_TIMESTAMP
                        WHERE id = ?
                        """, req.substituteTeacherId(), note, lessonLogId);
            }
        }

        Long subId;
        try {
            subId = jdbc.queryForObject("""
                    INSERT INTO staff_substitutions (
                        leave_request_id, lesson_date, session, period_no, class_id, subject_id,
                        original_teacher_id, substitute_teacher_id, lesson_log_id, status, note, assigned_by
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ASSIGNED', ?, ?)
                    RETURNING id
                    """, Long.class,
                    leaveId, req.lessonDate(), sess, req.periodNo(), req.classId(), req.subjectId().trim(),
                    leave.teacherId(), req.substituteTeacherId(), lessonLogId, note, p.getId());
        } catch (DataIntegrityViolationException ex) {
            throw new AppException(HttpStatus.CONFLICT, "SUBSTITUTE_CONFLICT",
                    "Tiết học này hoặc giáo viên dạy thay đã có lịch phân công dạy thay trùng.");
        }

        audit.record(p.getId().toString(), "USER", "STAFF_SUBSTITUTION_ASSIGNED", "STAFF_SUBSTITUTION",
                String.valueOf(subId), null, null, null, "SUCCESS");
        return loadSubstitutionById(subId);
    }

    private List<SubstituteCandidateDto> findCandidateTeachers(
            Long yearId, Long termId, Long versionId, LocalDate lessonDate, int dow, String session, int periodNo,
            String subjectId, Long leavingTeacherId) {
        return jdbc.query("""
                WITH subject_teachers AS (
                    SELECT DISTINCT u.id AS teacher_id, u.full_name
                    FROM users u
                    LEFT JOIN staff_profiles sp ON sp.user_id = u.id
                    WHERE u.status = 'ACTIVE'
                      AND u.id <> ?
                      AND (
                          sp.main_subject_id = ?
                          OR EXISTS (
                              SELECT 1 FROM teaching_assignments ta
                              JOIN classes c ON c.id = ta.class_id
                              WHERE ta.teacher_id = u.id AND ta.subject_id = ? AND c.academic_year_id = ?
                          )
                      )
                )
                SELECT st.teacher_id,
                       st.full_name,
                       (SELECT count(*) FROM staff_substitutions s2
                        WHERE s2.substitute_teacher_id = st.teacher_id AND s2.status = 'ASSIGNED') AS prior_sub_cnt
                FROM subject_teachers st
                WHERE NOT EXISTS (
                    SELECT 1 FROM timetable_entries te
                    WHERE te.version_id = ? AND te.teacher_id = st.teacher_id
                      AND te.day_of_week = ? AND te.session = ? AND te.period_no = ?
                )
                AND NOT EXISTS (
                    SELECT 1 FROM teacher_unavailability tu
                    WHERE tu.term_id = ? AND tu.teacher_id = st.teacher_id
                      AND tu.day_of_week = ? AND tu.session = ? AND tu.period_no = ?
                )
                AND NOT EXISTS (
                    SELECT 1 FROM staff_substitutions sub
                    WHERE sub.substitute_teacher_id = st.teacher_id
                      AND sub.lesson_date = ? AND sub.session = ? AND sub.period_no = ?
                      AND sub.status = 'ASSIGNED'
                )
                AND NOT EXISTS (
                    SELECT 1 FROM lesson_logs ll
                    WHERE ll.lesson_date = ? AND ll.session = ? AND ll.period_no = ?
                      AND COALESCE(ll.actual_teacher_id, ll.scheduled_teacher_id) = st.teacher_id
                )
                ORDER BY prior_sub_cnt ASC, st.full_name ASC
                LIMIT 15
                """, (rs, i) -> new SubstituteCandidateDto(
                rs.getLong("teacher_id"),
                rs.getString("full_name"),
                subjectId,
                rs.getLong("prior_sub_cnt"),
                true),
                leavingTeacherId, subjectId, subjectId, yearId,
                versionId, dow, session, periodNo,
                termId, dow, session, periodNo,
                lessonDate, session, periodNo,
                lessonDate, session, periodNo);
    }

    private StaffLeaveDto loadLeaveWithSubs(Long id) {
        List<StaffLeaveDto> rows = jdbc.query("""
                SELECT sl.*, tu.full_name AS teacher_name, d.name AS department_name,
                       ru.full_name AS reviewer_name,
                       (SELECT count(*) FROM staff_substitutions sub WHERE sub.leave_request_id = sl.id AND sub.status = 'ASSIGNED') AS sub_cnt
                FROM staff_leave_requests sl
                JOIN users tu ON tu.id = sl.teacher_id
                LEFT JOIN departments d ON d.id = sl.department_id
                LEFT JOIN users ru ON ru.id = sl.reviewer_id
                WHERE sl.id = ?
                """, (rs, i) -> mapLeave(rs, List.of()), id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "STAFF_LEAVE_NOT_FOUND", "Không tìm thấy đơn nghỉ phép giáo viên.");
        }
        StaffLeaveDto base = rows.getFirst();
        List<StaffSubstitutionDto> subs = jdbc.query("""
                SELECT sub.*, c.name AS class_name, s.name AS subject_name,
                       ou.full_name AS orig_name, su.full_name AS sub_name
                FROM staff_substitutions sub
                JOIN classes c ON c.id = sub.class_id
                JOIN subjects s ON s.id = sub.subject_id
                JOIN users ou ON ou.id = sub.original_teacher_id
                JOIN users su ON su.id = sub.substitute_teacher_id
                WHERE sub.leave_request_id = ?
                ORDER BY sub.lesson_date ASC, (sub.session = 'MORNING') DESC, sub.period_no ASC
                """, (rs, i) -> mapSubstitution(rs), id);

        return new StaffLeaveDto(
                base.id(), base.teacherId(), base.teacherName(), base.departmentId(), base.departmentName(),
                base.leaveType(), base.leaveTypeLabel(), base.fromDate(), base.toDate(),
                base.session(), base.sessionLabel(), base.reason(), base.status(), base.statusLabel(),
                base.reviewerId(), base.reviewerName(), base.reviewNote(), base.reviewedAt(),
                subs.stream().filter(s -> "ASSIGNED".equals(s.status())).count(),
                base.version(), base.createdAt(), subs);
    }

    private StaffSubstitutionDto loadSubstitutionById(Long id) {
        return jdbc.queryForObject("""
                SELECT sub.*, c.name AS class_name, s.name AS subject_name,
                       ou.full_name AS orig_name, su.full_name AS sub_name
                FROM staff_substitutions sub
                JOIN classes c ON c.id = sub.class_id
                JOIN subjects s ON s.id = sub.subject_id
                JOIN users ou ON ou.id = sub.original_teacher_id
                JOIN users su ON su.id = sub.substitute_teacher_id
                WHERE sub.id = ?
                """, (rs, i) -> mapSubstitution(rs), id);
    }

    private void requireSchoolLeaveManager(UserPrincipal p) {
        if (!isSchoolLeaveManager(p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "STAFF_LEAVE_FORBIDDEN",
                    "Chỉ Ban Giám hiệu hoặc Giáo vụ mới có quyền phân công dạy thay toàn trường.");
        }
    }

    private boolean isSchoolLeaveManager(UserPrincipal p) {
        return access.global(p, "principal", "giao_vu");
    }

    private void requireStaffOrTeacher(UserPrincipal p) {
        boolean ok = p.getGrants() != null && p.getGrants().stream()
                .anyMatch(g -> !Set.of("student", "guardian", "guest").contains(g.getRoleId()));
        if (!ok) {
            throw new AppException(HttpStatus.FORBIDDEN, "STAFF_LEAVE_FORBIDDEN",
                    "Chỉ cán bộ và giáo viên nhà trường mới được truy cập phân hệ Nghỉ phép & Dạy thay.");
        }
    }

    private List<String> findLeaderDepartmentIds(UserPrincipal p) {
        if (!access.role(p, "to_truong", "to_pho")) return List.of();
        List<String> depts = jdbc.queryForList("""
                SELECT department_id FROM department_members
                WHERE user_id = ? AND role_in_dept IN ('HEAD', 'DEPUTY')
                """, String.class, p.getId());
        if (!depts.isEmpty()) return depts;
        return jdbc.queryForList(
                "SELECT department_id FROM staff_profiles WHERE user_id = ? AND department_id IS NOT NULL",
                String.class, p.getId());
    }

    private String findUserDepartmentId(Long userId) {
        List<String> d = jdbc.queryForList(
                "SELECT department_id FROM staff_profiles WHERE user_id = ? AND department_id IS NOT NULL LIMIT 1",
                String.class, userId);
        if (!d.isEmpty()) return d.getFirst();
        d = jdbc.queryForList(
                "SELECT department_id FROM department_members WHERE user_id = ? LIMIT 1",
                String.class, userId);
        return d.isEmpty() ? null : d.getFirst();
    }

    private static StaffLeaveDto mapLeave(ResultSet rs, List<StaffSubstitutionDto> subs) throws SQLException {
        String type = rs.getString("leave_type");
        String sess = rs.getString("session");
        String st = rs.getString("status");
        return new StaffLeaveDto(
                rs.getLong("id"),
                rs.getLong("teacher_id"),
                rs.getString("teacher_name"),
                rs.getString("department_id"),
                rs.getString("department_name"),
                type,
                leaveTypeLabel(type),
                toLocalDate(rs.getDate("from_date")),
                toLocalDate(rs.getDate("to_date")),
                sess,
                leaveSessionLabel(sess),
                rs.getString("reason"),
                st,
                leaveStatusLabel(st),
                rs.getObject("reviewer_id") == null ? null : rs.getLong("reviewer_id"),
                rs.getString("reviewer_name"),
                rs.getString("review_note"),
                toInstant(rs.getTimestamp("reviewed_at")),
                rs.getLong("sub_cnt"),
                rs.getLong("version"),
                toInstant(rs.getTimestamp("created_at")),
                subs);
    }

    private static StaffSubstitutionDto mapSubstitution(ResultSet rs) throws SQLException {
        String sess = rs.getString("session");
        String st = rs.getString("status");
        return new StaffSubstitutionDto(
                rs.getLong("id"),
                rs.getLong("leave_request_id"),
                toLocalDate(rs.getDate("lesson_date")),
                sess,
                sessionLabel(sess),
                rs.getInt("period_no"),
                rs.getLong("class_id"),
                rs.getString("class_name"),
                rs.getString("subject_id"),
                rs.getString("subject_name"),
                rs.getLong("original_teacher_id"),
                rs.getString("orig_name"),
                rs.getLong("substitute_teacher_id"),
                rs.getString("sub_name"),
                rs.getObject("lesson_log_id") == null ? null : rs.getLong("lesson_log_id"),
                st,
                "ASSIGNED".equals(st) ? "Đã phân công dạy thay" : "Đã hủy",
                rs.getString("note"),
                toInstant(rs.getTimestamp("created_at")));
    }

    public static String leaveTypeLabel(String type) {
        if (type == null) return "";
        return switch (type) {
            case "SICK" -> "Nghỉ ốm / khám bệnh";
            case "PERSONAL" -> "Nghỉ việc riêng";
            case "OFFICIAL_DUTY" -> "Đi công tác / tập huấn";
            case "MATERNITY" -> "Chế độ thai sản";
            case "OTHER" -> "Lý do khác";
            default -> type;
        };
    }

    public static String leaveSessionLabel(String sess) {
        if (sess == null) return "";
        return switch (sess) {
            case "MORNING" -> "Buổi sáng";
            case "AFTERNOON" -> "Buổi chiều";
            case "ALL_DAY" -> "Cả ngày";
            default -> sess;
        };
    }

    public static String sessionLabel(String sess) {
        return "AFTERNOON".equals(sess) ? "Chiều" : "Sáng";
    }

    public static String leaveStatusLabel(String st) {
        if (st == null) return "";
        return switch (st) {
            case "PENDING" -> "Chờ Ban Giám hiệu duyệt";
            case "APPROVED" -> "Đã duyệt";
            case "REJECTED" -> "Từ chối";
            default -> st;
        };
    }

    private static String slotKey(LocalDate d, String sess, int periodNo, Long classId) {
        return d + "|" + sess + "|" + periodNo + "|" + classId;
    }
    private static boolean notBlank(String s) { return s != null && !s.trim().isEmpty(); }
    private static String trimToNull(String s, int maxLen) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : (t.length() <= maxLen ? t : t.substring(0, maxLen));
    }
    private static String limit(String s, int maxLen) { return s.length() <= maxLen ? s : s.substring(0, maxLen); }
    private static LocalDate toLocalDate(Date d) { return d == null ? null : d.toLocalDate(); }
    private static Instant toInstant(Timestamp ts) { return ts == null ? null : ts.toInstant(); }
}
