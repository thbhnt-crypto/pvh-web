package vn.edu.thptphanvanhon.backend.modules.correspondence;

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
import vn.edu.thptphanvanhon.backend.modules.correspondence.CorrespondenceDtos.*;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Time;
import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class CorrespondenceService {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<String> VALID_DIRECTIONS = Set.of("DEN", "DI");
    private static final Set<String> VALID_SCOPES = Set.of("BGH", "WHOLE_SCHOOL", "DEPARTMENT");

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final AcademicAccess access;
    private final AuditService audit;

    public CorrespondenceService(
            JdbcTemplate jdbc,
            NamedParameterJdbcTemplate namedJdbc,
            AcademicAccess access,
            AuditService audit) {
        this.jdbc = jdbc;
        this.namedJdbc = namedJdbc;
        this.access = access;
        this.audit = audit;
    }

    public record PagedDocs(CorrespondenceListData data, PageMeta meta) {}
    public record PagedCalendar(WorkCalendarListData data, PageMeta meta) {}

    public PagedDocs listDocuments(
            String direction, String status, Boolean overdueOnly, String q, int page, int size, UserPrincipal p) {
        requireStaffOrTeacher(p);
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Tham số phân trang không hợp lệ.");
        }
        LocalDate todayVn = LocalDate.now(VN_ZONE);
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource("todayVn", todayVn);
        if (!isCorrespondenceManager(p)) {
            where.append(" AND d.assignee_id = :viewerId ");
            params.addValue("viewerId", p.getId());
        }
        if (notBlank(direction)) {
            where.append(" AND d.direction = :direction ");
            params.addValue("direction", direction.trim().toUpperCase(Locale.ROOT));
        }
        if (notBlank(status)) {
            where.append(" AND d.status = :status ");
            params.addValue("status", status.trim().toUpperCase(Locale.ROOT));
        }
        if (Boolean.TRUE.equals(overdueOnly)) {
            where.append(" AND d.status <> 'COMPLETED' AND d.due_date IS NOT NULL AND d.due_date < :todayVn ");
        }
        if (notBlank(q)) {
            where.append(" AND (lower(d.register_no) LIKE :q OR lower(d.document_code) LIKE :q OR lower(d.agency) LIKE :q OR lower(d.summary) LIKE :q) ");
            params.addValue("q", "%" + q.trim().toLowerCase(Locale.ROOT) + "%");
        }

        Map<String, Object> sumRow = namedJdbc.queryForMap("""
                SELECT count(*) AS total_cnt,
                       count(*) FILTER (WHERE d.direction = 'DEN') AS den_cnt,
                       count(*) FILTER (WHERE d.direction = 'DI') AS di_cnt,
                       count(*) FILTER (WHERE d.status = 'IN_PROGRESS') AS in_prog_cnt,
                       count(*) FILTER (WHERE d.status <> 'COMPLETED' AND d.due_date IS NOT NULL AND d.due_date < :todayVn) AS overdue_cnt
                FROM correspondence_documents d
                """ + where, params);
        long total = ((Number) sumRow.get("total_cnt")).longValue();
        CorrespondenceSummaryDto summary = new CorrespondenceSummaryDto(
                total,
                ((Number) sumRow.get("den_cnt")).longValue(),
                ((Number) sumRow.get("di_cnt")).longValue(),
                ((Number) sumRow.get("in_prog_cnt")).longValue(),
                ((Number) sumRow.get("overdue_cnt")).longValue());

        params.addValue("limit", size);
        params.addValue("offset", (long) (page - 1) * size);
        List<CorrespondenceDocDto> items = namedJdbc.query("""
                SELECT d.*, u.full_name AS assignee_name
                FROM correspondence_documents d
                LEFT JOIN users u ON u.id = d.assignee_id
                """ + where + " ORDER BY d.document_date DESC, d.register_seq DESC, d.id DESC LIMIT :limit OFFSET :offset",
                params, (rs, i) -> mapDoc(rs, todayVn));

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new PagedDocs(new CorrespondenceListData(items, summary), new PageMeta(page, size, total, totalPages));
    }

    public CorrespondenceDocDto getDocument(Long id, UserPrincipal p) {
        requireStaffOrTeacher(p);
        CorrespondenceDocDto doc = loadDocById(id);
        if (!isCorrespondenceManager(p) && !Objects.equals(doc.assigneeId(), p.getId())) {
            throw new AppException(HttpStatus.FORBIDDEN, "CORRESPONDENCE_FORBIDDEN",
                    "Bạn không có quyền xem văn bản này.");
        }
        return doc;
    }

    @Transactional
    public CorrespondenceDocDto createDocument(CreateCorrespondenceRequest req, UserPrincipal p) {
        requireCorrespondenceManager(p);
        if (req == null || !notBlank(req.direction()) || !notBlank(req.documentCode())
                || !notBlank(req.agency()) || !notBlank(req.summary()) || req.documentDate() == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_CORRESPONDENCE_DATA",
                    "Vui lòng nhập đầy đủ loại công văn (DEN/DI), số ký hiệu, cơ quan ban hành, trích yếu và ngày văn bản.");
        }
        String direction = req.direction().trim().toUpperCase(Locale.ROOT);
        if (!VALID_DIRECTIONS.contains(direction)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_CORRESPONDENCE_DATA", "Loại công văn phải là DEN hoặc DI.");
        }
        LocalDate receivedDate = req.receivedDate() != null ? req.receivedDate() : req.documentDate();
        int regYear = receivedDate.getYear();

        // Tự động cấp số thứ tự theo năm + chiều (DEN/DI) trong khóa tư vấn tránh tranh chấp
        jdbc.queryForObject("SELECT pg_advisory_xact_lock(?)", Object.class,
                96124600L + regYear * 10L + ("DEN".equals(direction) ? 1L : 2L));
        Integer nextSeqObj = jdbc.queryForObject("""
                SELECT COALESCE(MAX(register_seq), 0) + 1
                FROM correspondence_documents
                WHERE register_year = ? AND direction = ?
                """, Integer.class, regYear, direction);
        int regSeq = nextSeqObj == null ? 1 : nextSeqObj;
        String regNo = notBlank(req.registerNo())
                ? limit(req.registerNo().trim().toUpperCase(Locale.ROOT), 64)
                : String.format("%s-%d-%04d", direction, regYear, regSeq);

        Long dupCnt = jdbc.queryForObject("""
                SELECT count(*) FROM correspondence_documents
                WHERE register_year = ? AND direction = ? AND register_no = ?
                """, Long.class, regYear, direction, regNo);
        if (dupCnt != null && dupCnt > 0) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_REGISTER_NO",
                    "Số vào sổ công văn '" + regNo + "' đã tồn tại trong năm " + regYear + " (" + directionLabel(direction) + ").");
        }

        String initStatus = req.assigneeId() != null ? "IN_PROGRESS" : "NEW";
        Long id;
        try {
            id = jdbc.queryForObject("""
                    INSERT INTO correspondence_documents (
                        direction, register_year, register_seq, register_no, document_code,
                        agency, summary, document_date, received_date, due_date,
                        assignee_id, attachment_name, status, created_by
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    RETURNING id
                    """, Long.class,
                    direction, regYear, regSeq, regNo, limit(req.documentCode().trim(), 80),
                    limit(req.agency().trim(), 200), limit(req.summary().trim(), 1000),
                    req.documentDate(), receivedDate, req.dueDate(),
                    req.assigneeId(), trimToNull(req.attachmentName(), 255), initStatus, p.getId());
        } catch (DataIntegrityViolationException ex) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_REGISTER_NO",
                    "Số vào sổ công văn '" + regNo + "' đã tồn tại trong năm " + regYear + " (" + directionLabel(direction) + ").");
        }

        audit.record(p.getId().toString(), "USER", "CORRESPONDENCE_CREATED", "CORRESPONDENCE_DOC",
                String.valueOf(id), null, null, null, "SUCCESS");
        return loadDocById(id);
    }

    @Transactional
    public CorrespondenceDocDto assignDocument(Long id, AssignCorrespondenceRequest req, UserPrincipal p) {
        requireCorrespondenceManager(p);
        CorrespondenceDocDto cur = loadDocById(id);
        if (req == null || req.assigneeId() == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_CORRESPONDENCE_DATA", "Vui lòng chọn người chủ trì xử lý.");
        }
        if (req.version() != null && !req.version().equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Văn bản đã được cập nhật ở phiên khác. Vui lòng tải lại.");
        }
        if ("COMPLETED".equals(cur.status())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "CORRESPONDENCE_ALREADY_COMPLETED",
                    "Văn bản đã hoàn thành xử lý.");
        }
        int updated = jdbc.update("""
                UPDATE correspondence_documents
                SET assignee_id = ?,
                    due_date = COALESCE(?, due_date),
                    resolution_note = COALESCE(?, resolution_note),
                    status = 'IN_PROGRESS',
                    version = version + 1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND version = ?
                """, req.assigneeId(), req.dueDate(), trimToNull(req.note(), 1000), id, cur.version());
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Văn bản đã bị cập nhật đồng thời.");
        }
        audit.record(p.getId().toString(), "USER", "CORRESPONDENCE_ASSIGNED", "CORRESPONDENCE_DOC",
                String.valueOf(id), null, null, null, "SUCCESS");
        return loadDocById(id);
    }

    @Transactional
    public CorrespondenceDocDto completeDocument(Long id, CompleteCorrespondenceRequest req, UserPrincipal p) {
        requireStaffOrTeacher(p);
        CorrespondenceDocDto cur = loadDocById(id);
        if (!isCorrespondenceManager(p) && !Objects.equals(cur.assigneeId(), p.getId())) {
            throw new AppException(HttpStatus.FORBIDDEN, "CORRESPONDENCE_FORBIDDEN",
                    "Chỉ người được giao xử lý hoặc Văn thư / Ban Giám hiệu mới được hoàn thành văn bản.");
        }
        if (req != null && req.version() != null && !req.version().equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Văn bản đã được cập nhật ở phiên khác. Vui lòng tải lại.");
        }
        String note = (req != null && notBlank(req.resolutionNote()))
                ? limit(req.resolutionNote().trim(), 1000)
                : "Đã hoàn thành xử lý theo yêu cầu.";
        int updated = jdbc.update("""
                UPDATE correspondence_documents
                SET status = 'COMPLETED',
                    resolution_note = ?,
                    completed_at = CURRENT_TIMESTAMP,
                    version = version + 1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND version = ?
                """, note, id, cur.version());
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Văn bản đã bị cập nhật đồng thời.");
        }
        audit.record(p.getId().toString(), "USER", "CORRESPONDENCE_COMPLETED", "CORRESPONDENCE_DOC",
                String.valueOf(id), null, null, null, "SUCCESS");
        return loadDocById(id);
    }

    public PagedCalendar listCalendar(LocalDate weekStart, String scope, int page, int size, UserPrincipal p) {
        requireStaffOrTeacher(p);
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Tham số phân trang không hợp lệ.");
        }
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (weekStart != null) {
            LocalDate monday = weekStart.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            where.append(" AND e.week_start = :weekStart ");
            params.addValue("weekStart", monday);
        }
        if (notBlank(scope)) {
            where.append(" AND e.scope = :scope ");
            params.addValue("scope", scope.trim().toUpperCase(Locale.ROOT));
        }

        Map<String, Object> sumRow = namedJdbc.queryForMap("""
                SELECT count(*) AS total_cnt,
                       count(*) FILTER (WHERE e.scope = 'BGH') AS bgh_cnt,
                       count(*) FILTER (WHERE e.scope = 'WHOLE_SCHOOL') AS school_cnt
                FROM work_calendar_events e
                """ + where, params);
        long total = ((Number) sumRow.get("total_cnt")).longValue();
        WorkCalendarSummaryDto summary = new WorkCalendarSummaryDto(
                total,
                ((Number) sumRow.get("bgh_cnt")).longValue(),
                ((Number) sumRow.get("school_cnt")).longValue());

        params.addValue("limit", size);
        params.addValue("offset", (long) (page - 1) * size);
        List<WorkCalendarEventDto> items = namedJdbc.query("""
                SELECT e.*, u.full_name AS lead_name
                FROM work_calendar_events e
                LEFT JOIN users u ON u.id = e.lead_user_id
                """ + where + " ORDER BY e.event_date DESC, e.start_time ASC, e.id DESC LIMIT :limit OFFSET :offset",
                params, (rs, i) -> mapEvent(rs));

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new PagedCalendar(new WorkCalendarListData(items, summary), new PageMeta(page, size, total, totalPages));
    }

    @Transactional
    public WorkCalendarEventDto createCalendarEvent(UpsertWorkCalendarRequest req, UserPrincipal p) {
        requireCalendarManager(p);
        if (req == null || req.eventDate() == null || req.startTime() == null || req.endTime() == null
                || !notBlank(req.title()) || req.endTime().isBefore(req.startTime())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_CALENDAR_EVENT",
                    "Vui lòng nhập tiêu đề, ngày và khung giờ hợp lệ (giờ kết thúc >= giờ bắt đầu).");
        }
        String scope = notBlank(req.scope()) ? req.scope().trim().toUpperCase(Locale.ROOT) : "WHOLE_SCHOOL";
        if (!VALID_SCOPES.contains(scope)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_CALENDAR_EVENT", "Phạm vi sự kiện không hợp lệ.");
        }
        LocalDate weekStart = req.weekStart() != null
                ? req.weekStart().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                : req.eventDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));

        Long id = jdbc.queryForObject("""
                INSERT INTO work_calendar_events (
                    week_start, event_date, start_time, end_time, title, location,
                    lead_user_id, participants, scope, notes, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class,
                weekStart, req.eventDate(), Time.valueOf(req.startTime()), Time.valueOf(req.endTime()),
                limit(req.title().trim(), 250), trimToNull(req.location(), 200),
                req.leadUserId(), trimToNull(req.participants(), 500),
                scope, trimToNull(req.notes(), 1000), p.getId());
        return loadEventById(id);
    }

    @Transactional
    public WorkCalendarEventDto updateCalendarEvent(Long id, UpsertWorkCalendarRequest req, UserPrincipal p) {
        requireCalendarManager(p);
        WorkCalendarEventDto cur = loadEventById(id);
        if (req == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_CALENDAR_EVENT", "Thiếu thông tin cập nhật lịch công tác.");
        }
        if (req.version() != null && !req.version().equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Lịch công tác đã thay đổi ở phiên khác.");
        }
        LocalDate eventDate = req.eventDate() != null ? req.eventDate() : cur.eventDate();
        LocalDate weekStart = eventDate.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalTime startTime = req.startTime() != null ? req.startTime() : cur.startTime();
        LocalTime endTime = req.endTime() != null ? req.endTime() : cur.endTime();
        if (endTime.isBefore(startTime)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_CALENDAR_EVENT", "Giờ kết thúc phải sau giờ bắt đầu.");
        }
        String scope = notBlank(req.scope()) ? req.scope().trim().toUpperCase(Locale.ROOT) : cur.scope();
        if (!VALID_SCOPES.contains(scope)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_CALENDAR_EVENT", "Phạm vi không hợp lệ.");
        }

        int updated = jdbc.update("""
                UPDATE work_calendar_events
                SET week_start = ?, event_date = ?, start_time = ?, end_time = ?,
                    title = ?, location = ?, lead_user_id = ?, participants = ?,
                    scope = ?, notes = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND version = ?
                """,
                weekStart, eventDate, Time.valueOf(startTime), Time.valueOf(endTime),
                notBlank(req.title()) ? limit(req.title().trim(), 250) : cur.title(),
                req.location() != null ? trimToNull(req.location(), 200) : cur.location(),
                req.leadUserId() != null ? req.leadUserId() : cur.leadUserId(),
                req.participants() != null ? trimToNull(req.participants(), 500) : cur.participants(),
                scope,
                req.notes() != null ? trimToNull(req.notes(), 1000) : cur.notes(),
                id, cur.version());
        if (updated == 0) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Lịch công tác đã bị thay đổi đồng thời.");
        }
        return loadEventById(id);
    }

    @Transactional
    public void deleteCalendarEvent(Long id, Long version, UserPrincipal p) {
        requireCalendarManager(p);
        WorkCalendarEventDto cur = loadEventById(id);
        if (version != null && !version.equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION", "Lịch công tác đã thay đổi ở phiên khác.");
        }
        jdbc.update("DELETE FROM work_calendar_events WHERE id = ?", id);
    }

    private CorrespondenceDocDto loadDocById(Long id) {
        LocalDate todayVn = LocalDate.now(VN_ZONE);
        List<CorrespondenceDocDto> rows = jdbc.query("""
                SELECT d.*, u.full_name AS assignee_name
                FROM correspondence_documents d
                LEFT JOIN users u ON u.id = d.assignee_id
                WHERE d.id = ?
                """, (rs, i) -> mapDoc(rs, todayVn), id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "CORRESPONDENCE_NOT_FOUND", "Không tìm thấy văn bản công văn.");
        }
        return rows.getFirst();
    }

    private WorkCalendarEventDto loadEventById(Long id) {
        List<WorkCalendarEventDto> rows = jdbc.query("""
                SELECT e.*, u.full_name AS lead_name
                FROM work_calendar_events e
                LEFT JOIN users u ON u.id = e.lead_user_id
                WHERE e.id = ?
                """, (rs, i) -> mapEvent(rs), id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "CALENDAR_EVENT_NOT_FOUND", "Không tìm thấy sự kiện lịch công tác.");
        }
        return rows.getFirst();
    }

    private void requireCorrespondenceManager(UserPrincipal p) {
        if (!isCorrespondenceManager(p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "CORRESPONDENCE_FORBIDDEN",
                    "Chỉ bộ phận Văn phòng / Văn thư hoặc Ban Giám hiệu mới có quyền quản lý sổ công văn.");
        }
    }

    private void requireCalendarManager(UserPrincipal p) {
        if (!access.role(p, "van_phong") && !access.global(p, "principal", "giao_vu")) {
            throw new AppException(HttpStatus.FORBIDDEN, "CALENDAR_FORBIDDEN",
                    "Chỉ Ban Giám hiệu, Văn phòng hoặc Giáo vụ mới được cập nhật lịch công tác tuần.");
        }
    }

    private boolean isCorrespondenceManager(UserPrincipal p) {
        return access.role(p, "van_phong") || access.global(p, "principal");
    }

    private void requireStaffOrTeacher(UserPrincipal p) {
        boolean ok = p.getGrants() != null && p.getGrants().stream()
                .anyMatch(g -> !Set.of("student", "guardian", "guest").contains(g.getRoleId()));
        if (!ok) {
            throw new AppException(HttpStatus.FORBIDDEN, "CORRESPONDENCE_FORBIDDEN",
                    "Chỉ cán bộ và giáo viên nhà trường mới được truy cập Văn thư & Lịch công tác.");
        }
    }

    private static CorrespondenceDocDto mapDoc(ResultSet rs, LocalDate todayVn) throws SQLException {
        String dir = rs.getString("direction");
        String st = rs.getString("status");
        LocalDate dueDate = toLocalDate(rs.getDate("due_date"));
        boolean overdue = !"COMPLETED".equals(st) && dueDate != null && dueDate.isBefore(todayVn);
        return new CorrespondenceDocDto(
                rs.getLong("id"),
                dir,
                directionLabel(dir),
                rs.getInt("register_year"),
                rs.getInt("register_seq"),
                rs.getString("register_no"),
                rs.getString("document_code"),
                rs.getString("agency"),
                rs.getString("summary"),
                toLocalDate(rs.getDate("document_date")),
                toLocalDate(rs.getDate("received_date")),
                dueDate,
                rs.getObject("assignee_id") == null ? null : rs.getLong("assignee_id"),
                rs.getString("assignee_name"),
                rs.getString("attachment_name"),
                st,
                statusLabel(st),
                overdue,
                rs.getString("resolution_note"),
                toInstant(rs.getTimestamp("completed_at")),
                rs.getLong("version"),
                toInstant(rs.getTimestamp("created_at")));
    }

    private static WorkCalendarEventDto mapEvent(ResultSet rs) throws SQLException {
        String sc = rs.getString("scope");
        return new WorkCalendarEventDto(
                rs.getLong("id"),
                toLocalDate(rs.getDate("week_start")),
                toLocalDate(rs.getDate("event_date")),
                toLocalTime(rs.getTime("start_time")),
                toLocalTime(rs.getTime("end_time")),
                rs.getString("title"),
                rs.getString("location"),
                rs.getObject("lead_user_id") == null ? null : rs.getLong("lead_user_id"),
                rs.getString("lead_name"),
                rs.getString("participants"),
                sc,
                scopeLabel(sc),
                rs.getString("notes"),
                rs.getLong("version"));
    }

    public static String directionLabel(String dir) {
        return "DI".equals(dir) ? "Công văn đi" : "Công văn đến";
    }

    public static String statusLabel(String st) {
        if (st == null) return "";
        return switch (st) {
            case "NEW" -> "Mới tiếp nhận";
            case "IN_PROGRESS" -> "Đang xử lý";
            case "COMPLETED" -> "Hoàn thành";
            default -> st;
        };
    }

    public static String scopeLabel(String sc) {
        if (sc == null) return "";
        return switch (sc) {
            case "BGH" -> "Ban Giám hiệu";
            case "WHOLE_SCHOOL" -> "Toàn trường";
            case "DEPARTMENT" -> "Tổ chuyên môn";
            default -> sc;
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
