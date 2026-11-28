package vn.edu.thptphanvanhon.backend.modules.facility;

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
import vn.edu.thptphanvanhon.backend.modules.facility.FacilityDtos.*;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class FacilityService {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter VN_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final String OPERATIONAL_NOTE =
            "Quy trình quản lý tài sản, đặt phòng chức năng kiểm trùng TKB và kiểm kê cuối năm áp dụng theo thông lệ trường THPT (cần thầy cô xác nhận danh mục thực tế).";
    private static final Set<String> VALID_CATEGORIES = Set.of(
            "COMPUTER", "PROJECTOR", "LAB_EQUIPMENT", "FURNITURE", "AUDIO_VISUAL", "SPORTS", "OTHER");
    private static final Set<String> VALID_CONDITIONS = Set.of(
            "GOOD", "FAIR", "NEEDS_REPAIR", "BROKEN", "DISPOSED");
    private static final Set<String> VALID_PRIORITIES = Set.of("LOW", "NORMAL", "HIGH", "URGENT");

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final AcademicAccess access;
    private final AuditService audit;

    public FacilityService(
            JdbcTemplate jdbc,
            NamedParameterJdbcTemplate namedJdbc,
            AcademicAccess access,
            AuditService audit) {
        this.jdbc = jdbc;
        this.namedJdbc = namedJdbc;
        this.access = access;
        this.audit = audit;
    }

    public record AssetPage(List<FacilityAssetDto> items, PageMeta meta) {}

    public List<RoomSummaryDto> listRooms(UserPrincipal p) {
        requireStaffOrTeacher(p);
        return jdbc.query("""
                SELECT r.id, r.code, r.name, r.type, r.capacity,
                       (SELECT count(*) FROM facility_assets fa WHERE fa.room_id = r.id AND fa.condition_status <> 'DISPOSED') AS asset_cnt,
                       (SELECT count(*) FROM facility_maintenance_tickets mt WHERE mt.room_id = r.id AND mt.status IN ('REPORTED', 'ASSIGNED', 'IN_PROGRESS')) AS open_tickets
                FROM rooms r
                ORDER BY r.type ASC, r.code ASC
                """, (rs, i) -> {
            String type = rs.getString("type");
            return new RoomSummaryDto(
                    rs.getLong("id"),
                    rs.getString("code"),
                    rs.getString("name"),
                    type,
                    roomTypeLabel(type),
                    rs.getObject("capacity") == null ? null : rs.getInt("capacity"),
                    rs.getLong("asset_cnt"),
                    rs.getLong("open_tickets"));
        });
    }

    public AssetPage listAssets(
            Long roomId, String category, String conditionStatus, Boolean bookable, String search, int page, int size, UserPrincipal p) {
        requireStaffOrTeacher(p);
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Tham số phân trang không hợp lệ.");
        }
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (roomId != null) {
            where.append(" AND fa.room_id = :roomId ");
            params.addValue("roomId", roomId);
        }
        if (notBlank(category)) {
            where.append(" AND fa.category = :category ");
            params.addValue("category", category.trim().toUpperCase(Locale.ROOT));
        }
        if (notBlank(conditionStatus)) {
            where.append(" AND fa.condition_status = :conditionStatus ");
            params.addValue("conditionStatus", conditionStatus.trim().toUpperCase(Locale.ROOT));
        }
        if (bookable != null) {
            where.append(" AND fa.bookable = :bookable ");
            params.addValue("bookable", bookable);
        }
        if (notBlank(search)) {
            where.append(" AND (lower(fa.name) LIKE :q OR lower(fa.asset_code) LIKE :q OR lower(COALESCE(r.code, '')) LIKE :q) ");
            params.addValue("q", "%" + search.trim().toLowerCase(Locale.ROOT) + "%");
        }

        String fromSql = " FROM facility_assets fa LEFT JOIN rooms r ON r.id = fa.room_id ";
        Long totalObj = namedJdbc.queryForObject("SELECT count(*) " + fromSql + where, params, Long.class);
        long total = totalObj == null ? 0L : totalObj;

        params.addValue("limit", size);
        params.addValue("offset", (long) (page - 1) * size);
        List<FacilityAssetDto> items = namedJdbc.query("""
                SELECT fa.*, r.code AS room_code, r.name AS room_name
                """ + fromSql + where + " ORDER BY r.code NULLS LAST, fa.asset_code ASC LIMIT :limit OFFSET :offset",
                params, (rs, i) -> mapAsset(rs));

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new AssetPage(items, new PageMeta(page, size, total, totalPages));
    }

    @Transactional
    public FacilityAssetDto createAsset(CreateAssetRequest req, UserPrincipal p) {
        requireFacilityManager(p);
        if (req == null || !notBlank(req.name()) || !notBlank(req.category())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ASSET_DATA",
                    "Vui lòng nhập tên thiết bị và phân loại tài sản.");
        }
        String cat = req.category().trim().toUpperCase(Locale.ROOT);
        if (!VALID_CATEGORIES.contains(cat)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ASSET_DATA", "Phân loại thiết bị không hợp lệ: " + cat);
        }
        String cond = notBlank(req.conditionStatus()) ? req.conditionStatus().trim().toUpperCase(Locale.ROOT) : "GOOD";
        if (!VALID_CONDITIONS.contains(cond)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ASSET_DATA", "Tình trạng thiết bị không hợp lệ.");
        }
        int qty = req.quantity() != null ? req.quantity() : 1;
        int yearInUse = req.yearInUse() != null ? req.yearInUse() : LocalDate.now(VN_ZONE).getYear();
        long unitVal = req.unitValueVnd() != null ? req.unitValueVnd() : 0L;
        if (qty < 1 || yearInUse < 1990 || yearInUse > 2100 || unitVal < 0) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ASSET_DATA",
                    "Số lượng (>=1), năm sử dụng (1990-2100) hoặc đơn giá (>=0) không hợp lệ.");
        }
        String code = notBlank(req.assetCode())
                ? limit(req.assetCode().trim().toUpperCase(Locale.ROOT), 64)
                : ("TB-" + cat.substring(0, Math.min(3, cat.length())) + "-" + (System.currentTimeMillis() % 1000000));

        Long dup = jdbc.queryForObject("SELECT count(*) FROM facility_assets WHERE asset_code = ?", Long.class, code);
        if (dup != null && dup > 0) {
            throw new AppException(HttpStatus.CONFLICT, "ASSET_CODE_DUPLICATE", "Mã thiết bị '" + code + "' đã tồn tại.");
        }
        boolean bookable = Boolean.TRUE.equals(req.bookable());

        Long id = jdbc.queryForObject("""
                INSERT INTO facility_assets (
                    asset_code, name, category, room_id, quantity, year_in_use, unit_value_vnd,
                    condition_status, bookable, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class,
                code, limit(req.name().trim(), 200), cat, req.roomId(), qty, yearInUse,
                unitVal, cond, bookable, trimToNull(req.notes(), 500));

        audit.record(p.getId().toString(), "USER", "FACILITY_ASSET_CREATED", "FACILITY_ASSET",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getAssetById(id);
    }

    @Transactional
    public FacilityAssetDto updateAsset(Long id, UpdateAssetRequest req, UserPrincipal p) {
        requireFacilityManager(p);
        FacilityAssetDto cur = getAssetById(id);
        if (req == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ASSET_DATA", "Thiếu dữ liệu cập nhật thiết bị.");
        }
        if (req.version() != null && !req.version().equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "VERSION_CONFLICT",
                    "Thiết bị đã được cập nhật ở phiên khác. Vui lòng tải lại.");
        }
        String name = notBlank(req.name()) ? limit(req.name().trim(), 200) : cur.name();
        String cat = notBlank(req.category()) ? req.category().trim().toUpperCase(Locale.ROOT) : cur.category();
        String cond = notBlank(req.conditionStatus()) ? req.conditionStatus().trim().toUpperCase(Locale.ROOT) : cur.conditionStatus();
        if (!VALID_CATEGORIES.contains(cat) || !VALID_CONDITIONS.contains(cond)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ASSET_DATA", "Phân loại hoặc tình trạng thiết bị không hợp lệ.");
        }
        Long roomId = req.roomId() != null ? req.roomId() : cur.roomId();
        int qty = req.quantity() != null ? req.quantity() : cur.quantity();
        int yearInUse = req.yearInUse() != null ? req.yearInUse() : cur.yearInUse();
        long unitVal = req.unitValueVnd() != null ? req.unitValueVnd() : cur.unitValueVnd();
        boolean bookable = req.bookable() != null ? req.bookable() : cur.bookable();
        String notes = req.notes() != null ? trimToNull(req.notes(), 500) : cur.notes();

        jdbc.update("""
                UPDATE facility_assets
                SET name = ?, category = ?, room_id = ?, quantity = ?, year_in_use = ?, unit_value_vnd = ?,
                    condition_status = ?, bookable = ?, notes = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, name, cat, roomId, qty, yearInUse, unitVal, cond, bookable, notes, id);

        audit.record(p.getId().toString(), "USER", "FACILITY_ASSET_UPDATED", "FACILITY_ASSET",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getAssetById(id);
    }

    public List<FacilityBookingDto> listBookings(
            Long roomId, Long assetId, LocalDate fromDate, LocalDate toDate, String status, Boolean mine, UserPrincipal p) {
        requireStaffOrTeacher(p);
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (roomId != null) {
            where.append(" AND b.room_id = :roomId ");
            params.addValue("roomId", roomId);
        }
        if (assetId != null) {
            where.append(" AND b.asset_id = :assetId ");
            params.addValue("assetId", assetId);
        }
        if (fromDate != null) {
            where.append(" AND b.booking_date >= :fromDate ");
            params.addValue("fromDate", fromDate);
        }
        if (toDate != null) {
            where.append(" AND b.booking_date <= :toDate ");
            params.addValue("toDate", toDate);
        }
        if (notBlank(status)) {
            where.append(" AND b.status = :status ");
            params.addValue("status", status.trim().toUpperCase(Locale.ROOT));
        }
        if (Boolean.TRUE.equals(mine)) {
            where.append(" AND b.booked_by = :mineUser ");
            params.addValue("mineUser", p.getId());
        }
        return namedJdbc.query("""
                SELECT b.*, r.code AS room_code, r.name AS room_name,
                       fa.asset_code, fa.name AS asset_name,
                       c.name AS class_name, u.full_name AS booked_by_name
                FROM facility_bookings b
                LEFT JOIN rooms r ON r.id = b.room_id
                LEFT JOIN facility_assets fa ON fa.id = b.asset_id
                LEFT JOIN classes c ON c.id = b.class_id
                JOIN users u ON u.id = b.booked_by
                """ + where + " ORDER BY b.booking_date DESC, b.session ASC, b.start_period ASC, b.id DESC LIMIT 300",
                params, (rs, i) -> mapBooking(rs));
    }

    @Transactional
    public FacilityBookingDto createBooking(CreateBookingRequest req, UserPrincipal p) {
        requireStaffOrTeacher(p);
        if (req == null || (req.roomId() == null && req.assetId() == null)
                || req.bookingDate() == null || !notBlank(req.session())
                || req.startPeriod() == null || req.endPeriod() == null || !notBlank(req.purpose())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_BOOKING_DATA",
                    "Vui lòng chọn phòng hoặc thiết bị, ngày sử dụng, buổi, tiết bắt đầu/kết thúc và mục đích sử dụng.");
        }
        String session = req.session().trim().toUpperCase(Locale.ROOT);
        if (!Set.of("MORNING", "AFTERNOON").contains(session)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_BOOKING_DATA", "Buổi phải là MORNING hoặc AFTERNOON.");
        }
        int startP = req.startPeriod();
        int endP = req.endPeriod();
        if (startP < 1 || endP > 5 || startP > endP) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_BOOKING_DATA",
                    "Tiết học hợp lệ từ tiết 1 đến tiết 5 và tiết bắt đầu <= tiết kết thúc.");
        }

        if (req.assetId() != null) {
            FacilityAssetDto asset = getAssetById(req.assetId());
            if ("BROKEN".equals(asset.conditionStatus()) || "DISPOSED".equals(asset.conditionStatus())) {
                throw new AppException(HttpStatus.BAD_REQUEST, "ASSET_UNAVAILABLE",
                        "Thiết bị đang hỏng hoặc đã thanh lý, không thể đăng ký mượn.");
            }
        }

        // (1) Kiểm trùng cứng với Thời khóa biểu PUBLISHED của phòng
        if (req.roomId() != null) {
            int isoDow = req.bookingDate().getDayOfWeek().getValue();
            List<Map<String, Object>> tkbConflicts = jdbc.queryForList("""
                    SELECT c.name AS class_name, te.subject_id, te.period_no
                    FROM timetable_entries te
                    JOIN timetable_versions tv ON tv.id = te.version_id
                    JOIN terms t ON t.id = tv.term_id
                    JOIN classes c ON c.id = te.class_id
                    WHERE tv.status = 'PUBLISHED'
                      AND ? BETWEEN t.start_date AND t.end_date
                      AND te.room_id = ?
                      AND te.day_of_week = ?
                      AND te.session = ?
                      AND te.period_no BETWEEN ? AND ?
                    ORDER BY te.period_no ASC
                    LIMIT 1
                    """, req.bookingDate(), req.roomId(), isoDow, session, startP, endP);
            if (!tkbConflicts.isEmpty()) {
                Map<String, Object> hit = tkbConflicts.getFirst();
                throw new AppException(HttpStatus.CONFLICT, "FACILITY_BOOKING_CONFLICT",
                        "Phòng đã có lịch Thời khóa biểu chính thức lớp " + hit.get("class_name")
                                + " (môn " + hit.get("subject_id") + ", tiết " + hit.get("period_no")
                                + " buổi " + sessionLabel(session) + " ngày " + req.bookingDate().format(VN_DATE) + ").");
            }

            // (2) Kiểm trùng cứng với Kỳ thi tập trung (exam_rooms + exam_schedules)
            String shiftPrefix = "MORNING".equals(session) ? "MORNING%" : "AFTERNOON%";
            List<Map<String, Object>> examConflicts = jdbc.queryForList("""
                    SELECT es.code AS session_code, sch.subject_id, er.room_label
                    FROM exam_rooms er
                    JOIN exam_schedules sch ON sch.id = er.schedule_id
                    JOIN exam_sessions es ON es.id = er.session_id
                    WHERE er.room_id = ?
                      AND sch.exam_date = ?
                      AND sch.shift LIKE ?
                      AND es.status <> 'CANCELLED'
                    LIMIT 1
                    """, req.roomId(), req.bookingDate(), shiftPrefix);
            if (!examConflicts.isEmpty()) {
                Map<String, Object> hit = examConflicts.getFirst();
                throw new AppException(HttpStatus.CONFLICT, "FACILITY_BOOKING_CONFLICT",
                        "Phòng đang được sử dụng cho kỳ thi tập trung " + hit.get("session_code")
                                + " (" + hit.get("room_label") + ", môn " + hit.get("subject_id")
                                + " ngày " + req.bookingDate().format(VN_DATE) + ").");
            }
        }

        // (3) Kiểm trùng cứng với lượt đặt CONFIRMED khác của cùng phòng hoặc thiết bị
        if (req.roomId() != null) {
            List<Map<String, Object>> roomConflicts = jdbc.queryForList("""
                    SELECT b.id, b.start_period, b.end_period, b.purpose, u.full_name AS booked_by_name
                    FROM facility_bookings b
                    JOIN users u ON u.id = b.booked_by
                    WHERE b.room_id = ?
                      AND b.booking_date = ?
                      AND b.session = ?
                      AND b.status = 'CONFIRMED'
                      AND b.start_period <= ?
                      AND b.end_period >= ?
                    LIMIT 1
                    """, req.roomId(), req.bookingDate(), session, endP, startP);
            if (!roomConflicts.isEmpty()) {
                Map<String, Object> hit = roomConflicts.getFirst();
                throw new AppException(HttpStatus.CONFLICT, "FACILITY_BOOKING_CONFLICT",
                        "Phòng đã được " + hit.get("booked_by_name") + " đặt từ tiết "
                                + hit.get("start_period") + " đến tiết " + hit.get("end_period")
                                + " (" + hit.get("purpose") + ").");
            }
        }

        if (req.assetId() != null) {
            List<Map<String, Object>> assetConflicts = jdbc.queryForList("""
                    SELECT b.id, b.start_period, b.end_period, b.purpose, u.full_name AS booked_by_name
                    FROM facility_bookings b
                    JOIN users u ON u.id = b.booked_by
                    WHERE b.asset_id = ?
                      AND b.booking_date = ?
                      AND b.session = ?
                      AND b.status = 'CONFIRMED'
                      AND b.start_period <= ?
                      AND b.end_period >= ?
                    LIMIT 1
                    """, req.assetId(), req.bookingDate(), session, endP, startP);
            if (!assetConflicts.isEmpty()) {
                Map<String, Object> hit = assetConflicts.getFirst();
                throw new AppException(HttpStatus.CONFLICT, "FACILITY_BOOKING_CONFLICT",
                        "Thiết bị đã được " + hit.get("booked_by_name") + " mượn từ tiết "
                                + hit.get("start_period") + " đến tiết " + hit.get("end_period")
                                + " (" + hit.get("purpose") + ").");
            }
        }

        Long id = jdbc.queryForObject("""
                INSERT INTO facility_bookings (
                    room_id, asset_id, booking_date, session, start_period, end_period,
                    purpose, class_id, booked_by, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CONFIRMED')
                RETURNING id
                """, Long.class,
                req.roomId(), req.assetId(), req.bookingDate(), session, startP, endP,
                limit(req.purpose().trim(), 300), req.classId(), p.getId());

        audit.record(p.getId().toString(), "USER", "FACILITY_BOOKING_CREATED", "FACILITY_BOOKING",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getBookingById(id);
    }

    @Transactional
    public FacilityBookingDto cancelBooking(Long id, UserPrincipal p) {
        FacilityBookingDto cur = getBookingById(id);
        if (!cur.bookedBy().equals(p.getId()) && !isFacilityManager(p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "FACILITY_FORBIDDEN",
                    "Chỉ người đặt hoặc bộ phận Văn phòng / Giáo vụ / BGH mới được hủy lịch đặt.");
        }
        if ("CANCELLED".equals(cur.status())) {
            return cur;
        }
        jdbc.update("UPDATE facility_bookings SET status = 'CANCELLED', version = version + 1 WHERE id = ?", id);
        audit.record(p.getId().toString(), "USER", "FACILITY_BOOKING_CANCELLED", "FACILITY_BOOKING",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getBookingById(id);
    }

    public List<MaintenanceTicketDto> listMaintenance(String status, String priority, Long roomId, UserPrincipal p) {
        requireStaffOrTeacher(p);
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (notBlank(status)) {
            where.append(" AND mt.status = :status ");
            params.addValue("status", status.trim().toUpperCase(Locale.ROOT));
        }
        if (notBlank(priority)) {
            where.append(" AND mt.priority = :priority ");
            params.addValue("priority", priority.trim().toUpperCase(Locale.ROOT));
        }
        if (roomId != null) {
            where.append(" AND mt.room_id = :roomId ");
            params.addValue("roomId", roomId);
        }
        return namedJdbc.query("""
                SELECT mt.*, r.code AS room_code, r.name AS room_name,
                       fa.asset_code, fa.name AS asset_name,
                       rep.full_name AS reported_by_name, asg.full_name AS assigned_to_name
                FROM facility_maintenance_tickets mt
                LEFT JOIN rooms r ON r.id = mt.room_id
                LEFT JOIN facility_assets fa ON fa.id = mt.asset_id
                JOIN users rep ON rep.id = mt.reported_by
                LEFT JOIN users asg ON asg.id = mt.assigned_to
                """ + where + " ORDER BY mt.reported_at DESC, mt.id DESC LIMIT 300",
                params, (rs, i) -> mapTicket(rs));
    }

    @Transactional
    public MaintenanceTicketDto createMaintenance(CreateMaintenanceRequest req, UserPrincipal p) {
        requireStaffOrTeacher(p);
        if (req == null || !notBlank(req.title()) || !notBlank(req.description())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_MAINTENANCE_DATA",
                    "Vui lòng nhập tiêu đề và mô tả sự cố/hư hỏng.");
        }
        String priority = notBlank(req.priority()) ? req.priority().trim().toUpperCase(Locale.ROOT) : "NORMAL";
        if (!VALID_PRIORITIES.contains(priority)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_MAINTENANCE_DATA", "Mức độ ưu tiên không hợp lệ.");
        }
        Long roomId = req.roomId();
        if (roomId == null && req.assetId() != null) {
            roomId = getAssetById(req.assetId()).roomId();
        }
        String code = "BH-" + LocalDate.now(VN_ZONE).format(DateTimeFormatter.BASIC_ISO_DATE) + "-" + (System.nanoTime() % 100000);
        Long id = jdbc.queryForObject("""
                INSERT INTO facility_maintenance_tickets (
                    ticket_code, room_id, asset_id, title, description, priority, status, reported_by
                ) VALUES (?, ?, ?, ?, ?, ?, 'REPORTED', ?)
                RETURNING id
                """, Long.class,
                limit(code, 64), roomId, req.assetId(),
                limit(req.title().trim(), 200), limit(req.description().trim(), 1000),
                priority, p.getId());

        if (req.assetId() != null) {
            jdbc.update("""
                    UPDATE facility_assets
                    SET condition_status = 'NEEDS_REPAIR', version = version + 1, updated_at = CURRENT_TIMESTAMP
                    WHERE id = ? AND condition_status IN ('GOOD', 'FAIR')
                    """, req.assetId());
        }

        audit.record(p.getId().toString(), "USER", "FACILITY_MAINTENANCE_REPORTED", "MAINTENANCE_TICKET",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getTicketById(id);
    }

    @Transactional
    public MaintenanceTicketDto assignMaintenance(Long id, AssignMaintenanceRequest req, UserPrincipal p) {
        requireFacilityManager(p);
        MaintenanceTicketDto cur = getTicketById(id);
        if (req == null || req.assignedTo() == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_MAINTENANCE_DATA", "Vui lòng chọn nhân sự tiếp nhận xử lý.");
        }
        if ("COMPLETED".equals(cur.status()) || "CLOSED".equals(cur.status())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_TICKET_STATE", "Phiếu báo hỏng đã hoàn thành.");
        }
        jdbc.update("""
                UPDATE facility_maintenance_tickets
                SET assigned_to = ?, status = 'ASSIGNED', assigned_at = CURRENT_TIMESTAMP,
                    resolution_note = COALESCE(?, resolution_note), version = version + 1
                WHERE id = ?
                """, req.assignedTo(), trimToNull(req.note(), 1000), id);

        audit.record(p.getId().toString(), "USER", "FACILITY_MAINTENANCE_ASSIGNED", "MAINTENANCE_TICKET",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getTicketById(id);
    }

    @Transactional
    public MaintenanceTicketDto completeMaintenance(Long id, CompleteMaintenanceRequest req, UserPrincipal p) {
        MaintenanceTicketDto cur = getTicketById(id);
        boolean isAssignee = cur.assignedTo() != null && cur.assignedTo().equals(p.getId());
        if (!isAssignee && !isFacilityManager(p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "FACILITY_FORBIDDEN",
                    "Chỉ người được giao xử lý hoặc bộ phận Văn phòng / BGH mới được xác nhận hoàn thành sửa chữa.");
        }
        String resNote = req != null && notBlank(req.resolutionNote())
                ? limit(req.resolutionNote().trim(), 1000)
                : "Đã kiểm tra và hoàn tất khắc phục sự cố.";
        String afterCond = req != null && notBlank(req.assetConditionAfter())
                ? req.assetConditionAfter().trim().toUpperCase(Locale.ROOT)
                : "GOOD";
        if (!VALID_CONDITIONS.contains(afterCond)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_ASSET_DATA", "Tình trạng thiết bị sau sửa chữa không hợp lệ.");
        }

        jdbc.update("""
                UPDATE facility_maintenance_tickets
                SET status = 'COMPLETED', resolution_note = ?, completed_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, resNote, id);

        if (cur.assetId() != null) {
            jdbc.update("""
                    UPDATE facility_assets
                    SET condition_status = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                    """, afterCond, cur.assetId());
        }

        audit.record(p.getId().toString(), "USER", "FACILITY_MAINTENANCE_COMPLETED", "MAINTENANCE_TICKET",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getTicketById(id);
    }

    public List<InventorySummaryDto> listInventories(Long academicYearId, UserPrincipal p) {
        requireFacilityManager(p);
        if (academicYearId == null) {
            return jdbc.query("""
                    SELECT fi.*, ay.name AS year_name, u.full_name AS conducted_by_name,
                           (SELECT count(*) FROM facility_inventory_items i WHERE i.inventory_id = fi.id) AS item_cnt,
                           (SELECT count(*) FROM facility_inventory_items i WHERE i.inventory_id = fi.id AND (i.actual_qty <> i.expected_qty OR i.discrepancy_note IS NOT NULL)) AS disc_cnt
                    FROM facility_inventories fi
                    JOIN academic_years ay ON ay.id = fi.academic_year_id
                    LEFT JOIN users u ON u.id = fi.conducted_by
                    ORDER BY fi.inventory_date DESC, fi.id DESC
                    """, (rs, i) -> mapInventorySummary(rs));
        }
        return jdbc.query("""
                SELECT fi.*, ay.name AS year_name, u.full_name AS conducted_by_name,
                       (SELECT count(*) FROM facility_inventory_items i WHERE i.inventory_id = fi.id) AS item_cnt,
                       (SELECT count(*) FROM facility_inventory_items i WHERE i.inventory_id = fi.id AND (i.actual_qty <> i.expected_qty OR i.discrepancy_note IS NOT NULL)) AS disc_cnt
                FROM facility_inventories fi
                JOIN academic_years ay ON ay.id = fi.academic_year_id
                LEFT JOIN users u ON u.id = fi.conducted_by
                WHERE fi.academic_year_id = ?
                ORDER BY fi.inventory_date DESC, fi.id DESC
                """, (rs, i) -> mapInventorySummary(rs), academicYearId);
    }

    @Transactional
    public InventoryDetailDto createInventory(CreateInventoryRequest req, UserPrincipal p) {
        requireFacilityManager(p);
        Long yearId = (req != null && req.academicYearId() != null) ? req.academicYearId() : findCurrentAcademicYearId();
        LocalDate invDate = (req != null && req.inventoryDate() != null) ? req.inventoryDate() : LocalDate.now(VN_ZONE);
        String title = (req != null && notBlank(req.title()))
                ? limit(req.title().trim(), 200)
                : ("Kiểm kê cơ sở vật chất năm học (" + invDate.format(VN_DATE) + ")");
        String code = "KK-" + invDate.format(DateTimeFormatter.BASIC_ISO_DATE) + "-" + (System.nanoTime() % 10000);

        Long id = jdbc.queryForObject("""
                INSERT INTO facility_inventories (
                    code, academic_year_id, title, inventory_date, status, conducted_by, notes
                ) VALUES (?, ?, ?, ?, 'DRAFT', ?, ?)
                RETURNING id
                """, Long.class,
                limit(code, 64), yearId, title, invDate, p.getId(),
                req == null ? null : trimToNull(req.notes(), 1000));

        // Chụp danh sách thiết bị hiện hành chưa thanh lý
        jdbc.update("""
                INSERT INTO facility_inventory_items (inventory_id, asset_id, expected_qty, actual_qty, observed_condition)
                SELECT ?, fa.id, fa.quantity, fa.quantity, fa.condition_status
                FROM facility_assets fa
                WHERE fa.condition_status <> 'DISPOSED'
                ORDER BY fa.id
                """, id);

        audit.record(p.getId().toString(), "USER", "FACILITY_INVENTORY_CREATED", "FACILITY_INVENTORY",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getInventoryDetail(id, p);
    }

    public InventoryDetailDto getInventoryDetail(Long id, UserPrincipal p) {
        requireFacilityManager(p);
        List<InventorySummaryDto> sumRows = jdbc.query("""
                SELECT fi.*, ay.name AS year_name, u.full_name AS conducted_by_name,
                       (SELECT count(*) FROM facility_inventory_items i WHERE i.inventory_id = fi.id) AS item_cnt,
                       (SELECT count(*) FROM facility_inventory_items i WHERE i.inventory_id = fi.id AND (i.actual_qty <> i.expected_qty OR i.discrepancy_note IS NOT NULL)) AS disc_cnt
                FROM facility_inventories fi
                JOIN academic_years ay ON ay.id = fi.academic_year_id
                LEFT JOIN users u ON u.id = fi.conducted_by
                WHERE fi.id = ?
                """, (rs, i) -> mapInventorySummary(rs), id);
        if (sumRows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "INVENTORY_NOT_FOUND", "Không tìm thấy đợt kiểm kê tài sản.");
        }
        List<InventoryItemDto> items = jdbc.query("""
                SELECT ii.id, ii.asset_id, fa.asset_code, fa.name AS asset_name,
                       r.code AS room_code, r.name AS room_name,
                       ii.expected_qty, ii.actual_qty, ii.observed_condition, ii.discrepancy_note
                FROM facility_inventory_items ii
                JOIN facility_assets fa ON fa.id = ii.asset_id
                LEFT JOIN rooms r ON r.id = fa.room_id
                WHERE ii.inventory_id = ?
                ORDER BY r.code NULLS LAST, fa.asset_code ASC
                """, (rs, i) -> {
            int exp = rs.getInt("expected_qty");
            int act = rs.getInt("actual_qty");
            String cond = rs.getString("observed_condition");
            return new InventoryItemDto(
                    rs.getLong("id"),
                    rs.getLong("asset_id"),
                    rs.getString("asset_code"),
                    rs.getString("asset_name"),
                    rs.getString("room_code"),
                    rs.getString("room_name"),
                    exp, act, act - exp,
                    cond, conditionLabel(cond),
                    rs.getString("discrepancy_note"));
        }, id);
        return new InventoryDetailDto(sumRows.getFirst(), items);
    }

    @Transactional
    public InventoryDetailDto updateInventoryItems(Long id, UpdateInventoryItemsRequest req, UserPrincipal p) {
        requireFacilityManager(p);
        InventoryDetailDto cur = getInventoryDetail(id, p);
        if ("COMPLETED".equals(cur.summary().status())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVENTORY_ALREADY_COMPLETED",
                    "Đợt kiểm kê đã chốt hoàn thành, không thể chỉnh sửa.");
        }
        if (req == null || req.items() == null || req.items().isEmpty()) {
            return cur;
        }
        for (InventoryItemUpdateEntry entry : req.items()) {
            if (entry == null || entry.assetId() == null) continue;
            if (entry.actualQty() != null && entry.actualQty() < 0) {
                throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_INVENTORY_ITEM", "Số lượng thực tế không được âm.");
            }
            if (notBlank(entry.observedCondition())
                    && !VALID_CONDITIONS.contains(entry.observedCondition().trim().toUpperCase(Locale.ROOT))) {
                throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_INVENTORY_ITEM", "Tình trạng kiểm kê không hợp lệ.");
            }
            jdbc.update("""
                    UPDATE facility_inventory_items
                    SET actual_qty = COALESCE(?, actual_qty),
                        observed_condition = COALESCE(?, observed_condition),
                        discrepancy_note = ?
                    WHERE inventory_id = ? AND asset_id = ?
                    """,
                    entry.actualQty(),
                    notBlank(entry.observedCondition()) ? entry.observedCondition().trim().toUpperCase(Locale.ROOT) : null,
                    trimToNull(entry.discrepancyNote(), 500),
                    id, entry.assetId());
        }
        return getInventoryDetail(id, p);
    }

    @Transactional
    public InventoryDetailDto completeInventory(Long id, UserPrincipal p) {
        requireFacilityManager(p);
        InventoryDetailDto cur = getInventoryDetail(id, p);
        if ("COMPLETED".equals(cur.summary().status())) {
            return cur;
        }
        jdbc.update("""
                UPDATE facility_inventories
                SET status = 'COMPLETED', completed_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, id);
        // Đồng bộ tình trạng quan sát được về bảng tài sản
        jdbc.update("""
                UPDATE facility_assets fa
                SET condition_status = ii.observed_condition,
                    version = fa.version + 1,
                    updated_at = CURRENT_TIMESTAMP
                FROM facility_inventory_items ii
                WHERE ii.inventory_id = ? AND ii.asset_id = fa.id
                  AND fa.condition_status <> ii.observed_condition
                """, id);

        audit.record(p.getId().toString(), "USER", "FACILITY_INVENTORY_COMPLETED", "FACILITY_INVENTORY",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getInventoryDetail(id, p);
    }

    public FacilityStatsDto getStats(UserPrincipal p) {
        requireFacilityManager(p);
        long totalRooms = countLong("SELECT count(*) FROM rooms");
        Map<String, Object> assetAgg = jdbc.queryForMap("""
                SELECT count(*) AS total_assets,
                       COALESCE(sum(quantity), 0) AS total_units,
                       COALESCE(sum(quantity::bigint * unit_value_vnd), 0) AS total_val,
                       count(*) FILTER (WHERE bookable = TRUE AND condition_status NOT IN ('BROKEN', 'DISPOSED')) AS bookable_cnt
                FROM facility_assets
                """);
        long upcomingBookings = countLong(
                "SELECT count(*) FROM facility_bookings WHERE status = 'CONFIRMED' AND booking_date >= ?",
                LocalDate.now(VN_ZONE));
        long openMaint = countLong(
                "SELECT count(*) FROM facility_maintenance_tickets WHERE status IN ('REPORTED', 'ASSIGNED', 'IN_PROGRESS')");

        List<CodeCountDto> byCondition = jdbc.query("""
                SELECT condition_status AS code, count(*) AS cnt
                FROM facility_assets
                GROUP BY condition_status
                ORDER BY condition_status
                """, (rs, i) -> new CodeCountDto(
                rs.getString("code"), conditionLabel(rs.getString("code")), rs.getLong("cnt")));

        List<CodeCountDto> byCategory = jdbc.query("""
                SELECT category AS code, count(*) AS cnt
                FROM facility_assets
                GROUP BY category
                ORDER BY category
                """, (rs, i) -> new CodeCountDto(
                rs.getString("code"), categoryLabel(rs.getString("code")), rs.getLong("cnt")));

        List<CodeCountDto> maintByStatus = jdbc.query("""
                SELECT status AS code, count(*) AS cnt
                FROM facility_maintenance_tickets
                GROUP BY status
                ORDER BY status
                """, (rs, i) -> new CodeCountDto(
                rs.getString("code"), maintenanceStatusLabel(rs.getString("code")), rs.getLong("cnt")));

        return new FacilityStatsDto(
                totalRooms,
                ((Number) assetAgg.get("total_assets")).longValue(),
                ((Number) assetAgg.get("total_units")).longValue(),
                ((Number) assetAgg.get("total_val")).longValue(),
                ((Number) assetAgg.get("bookable_cnt")).longValue(),
                upcomingBookings,
                openMaint,
                byCondition, byCategory, maintByStatus, OPERATIONAL_NOTE);
    }

    private FacilityAssetDto getAssetById(Long id) {
        List<FacilityAssetDto> rows = jdbc.query("""
                SELECT fa.*, r.code AS room_code, r.name AS room_name
                FROM facility_assets fa
                LEFT JOIN rooms r ON r.id = fa.room_id
                WHERE fa.id = ?
                """, (rs, i) -> mapAsset(rs), id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "ASSET_NOT_FOUND", "Không tìm thấy thiết bị/tài sản.");
        }
        return rows.getFirst();
    }

    private FacilityBookingDto getBookingById(Long id) {
        List<FacilityBookingDto> rows = jdbc.query("""
                SELECT b.*, r.code AS room_code, r.name AS room_name,
                       fa.asset_code, fa.name AS asset_name,
                       c.name AS class_name, u.full_name AS booked_by_name
                FROM facility_bookings b
                LEFT JOIN rooms r ON r.id = b.room_id
                LEFT JOIN facility_assets fa ON fa.id = b.asset_id
                LEFT JOIN classes c ON c.id = b.class_id
                JOIN users u ON u.id = b.booked_by
                WHERE b.id = ?
                """, (rs, i) -> mapBooking(rs), id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "Không tìm thấy lịch đặt phòng/thiết bị.");
        }
        return rows.getFirst();
    }

    private MaintenanceTicketDto getTicketById(Long id) {
        List<MaintenanceTicketDto> rows = jdbc.query("""
                SELECT mt.*, r.code AS room_code, r.name AS room_name,
                       fa.asset_code, fa.name AS asset_name,
                       rep.full_name AS reported_by_name, asg.full_name AS assigned_to_name
                FROM facility_maintenance_tickets mt
                LEFT JOIN rooms r ON r.id = mt.room_id
                LEFT JOIN facility_assets fa ON fa.id = mt.asset_id
                JOIN users rep ON rep.id = mt.reported_by
                LEFT JOIN users asg ON asg.id = mt.assigned_to
                WHERE mt.id = ?
                """, (rs, i) -> mapTicket(rs), id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "MAINTENANCE_TICKET_NOT_FOUND", "Không tìm thấy phiếu báo hỏng.");
        }
        return rows.getFirst();
    }

    private void requireFacilityManager(UserPrincipal p) {
        if (!isFacilityManager(p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "FACILITY_FORBIDDEN",
                    "Chỉ cán bộ Văn phòng, Giáo vụ hoặc Ban Giám hiệu mới có quyền quản trị cơ sở vật chất.");
        }
    }

    private boolean isFacilityManager(UserPrincipal p) {
        return access.role(p, "van_phong") || access.global(p, "giao_vu", "principal");
    }

    private void requireStaffOrTeacher(UserPrincipal p) {
        boolean hasNonStudentRole = p.getGrants() != null && p.getGrants().stream()
                .anyMatch(g -> !Set.of("student", "guardian").contains(g.getRoleId()));
        if (!hasNonStudentRole) {
            throw new AppException(HttpStatus.FORBIDDEN, "FACILITY_FORBIDDEN",
                    "Chỉ cán bộ và giáo viên nhà trường mới có quyền truy cập phân hệ Cơ sở vật chất.");
        }
    }

    private Long findCurrentAcademicYearId() {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM academic_years WHERE is_current = TRUE ORDER BY id DESC LIMIT 1", Long.class);
        if (!ids.isEmpty()) return ids.getFirst();
        ids = jdbc.queryForList("SELECT id FROM academic_years ORDER BY start_date DESC LIMIT 1", Long.class);
        return ids.isEmpty() ? null : ids.getFirst();
    }

    private long countLong(String sql, Object... args) {
        Long v = jdbc.queryForObject(sql, Long.class, args);
        return v == null ? 0L : v;
    }

    private static FacilityAssetDto mapAsset(ResultSet rs) throws SQLException {
        String cat = rs.getString("category");
        String cond = rs.getString("condition_status");
        return new FacilityAssetDto(
                rs.getLong("id"),
                rs.getString("asset_code"),
                rs.getString("name"),
                cat,
                categoryLabel(cat),
                rs.getObject("room_id") == null ? null : rs.getLong("room_id"),
                rs.getString("room_code"),
                rs.getString("room_name"),
                rs.getInt("quantity"),
                rs.getInt("year_in_use"),
                rs.getLong("unit_value_vnd"),
                cond,
                conditionLabel(cond),
                rs.getBoolean("bookable"),
                rs.getString("notes"),
                rs.getLong("version"),
                toInstant(rs.getTimestamp("updated_at"))
        );
    }

    private static FacilityBookingDto mapBooking(ResultSet rs) throws SQLException {
        String sess = rs.getString("session");
        String st = rs.getString("status");
        return new FacilityBookingDto(
                rs.getLong("id"),
                rs.getObject("room_id") == null ? null : rs.getLong("room_id"),
                rs.getString("room_code"),
                rs.getString("room_name"),
                rs.getObject("asset_id") == null ? null : rs.getLong("asset_id"),
                rs.getString("asset_code"),
                rs.getString("asset_name"),
                toLocalDate(rs.getDate("booking_date")),
                sess,
                sessionLabel(sess),
                rs.getInt("start_period"),
                rs.getInt("end_period"),
                rs.getString("purpose"),
                rs.getObject("class_id") == null ? null : rs.getLong("class_id"),
                rs.getString("class_name"),
                rs.getLong("booked_by"),
                rs.getString("booked_by_name"),
                st,
                bookingStatusLabel(st),
                toInstant(rs.getTimestamp("created_at"))
        );
    }

    private static MaintenanceTicketDto mapTicket(ResultSet rs) throws SQLException {
        String pr = rs.getString("priority");
        String st = rs.getString("status");
        return new MaintenanceTicketDto(
                rs.getLong("id"),
                rs.getString("ticket_code"),
                rs.getObject("room_id") == null ? null : rs.getLong("room_id"),
                rs.getString("room_code"),
                rs.getString("room_name"),
                rs.getObject("asset_id") == null ? null : rs.getLong("asset_id"),
                rs.getString("asset_code"),
                rs.getString("asset_name"),
                rs.getString("title"),
                rs.getString("description"),
                pr,
                priorityLabel(pr),
                st,
                maintenanceStatusLabel(st),
                rs.getLong("reported_by"),
                rs.getString("reported_by_name"),
                rs.getObject("assigned_to") == null ? null : rs.getLong("assigned_to"),
                rs.getString("assigned_to_name"),
                rs.getString("resolution_note"),
                toInstant(rs.getTimestamp("reported_at")),
                toInstant(rs.getTimestamp("assigned_at")),
                toInstant(rs.getTimestamp("completed_at"))
        );
    }

    private static InventorySummaryDto mapInventorySummary(ResultSet rs) throws SQLException {
        String st = rs.getString("status");
        return new InventorySummaryDto(
                rs.getLong("id"),
                rs.getString("code"),
                rs.getLong("academic_year_id"),
                rs.getString("year_name"),
                rs.getString("title"),
                toLocalDate(rs.getDate("inventory_date")),
                st,
                "COMPLETED".equals(st) ? "Đã hoàn thành kiểm kê" : "Đang kiểm kê",
                rs.getObject("conducted_by") == null ? null : rs.getLong("conducted_by"),
                rs.getString("conducted_by_name"),
                rs.getString("notes"),
                rs.getLong("item_cnt"),
                rs.getLong("disc_cnt"),
                toInstant(rs.getTimestamp("created_at")),
                toInstant(rs.getTimestamp("completed_at"))
        );
    }

    public static String roomTypeLabel(String type) {
        if (type == null) return "";
        return switch (type) {
            case "CLASSROOM" -> "Phòng học";
            case "LAB" -> "Phòng thực hành / Tin học";
            case "GYM" -> "Nhà đa năng / Sân thể chất";
            default -> type;
        };
    }

    public static String categoryLabel(String cat) {
        if (cat == null) return "";
        return switch (cat) {
            case "COMPUTER" -> "Máy tính / CNTT";
            case "PROJECTOR" -> "Máy chiếu / Màn hình";
            case "LAB_EQUIPMENT" -> "Thiết bị thí nghiệm";
            case "FURNITURE" -> "Bàn ghế / Nội thất";
            case "AUDIO_VISUAL" -> "Âm thanh / Nghe nhìn";
            case "SPORTS" -> "Dụng cụ thể thao";
            case "OTHER" -> "Thiết bị khác";
            default -> cat;
        };
    }

    public static String conditionLabel(String cond) {
        if (cond == null) return "";
        return switch (cond) {
            case "GOOD" -> "Tốt";
            case "FAIR" -> "Bình thường";
            case "NEEDS_REPAIR" -> "Cần sửa chữa";
            case "BROKEN" -> "Hư hỏng";
            case "DISPOSED" -> "Đã thanh lý";
            default -> cond;
        };
    }

    public static String sessionLabel(String sess) {
        return "AFTERNOON".equals(sess) ? "Chiều" : "Sáng";
    }

    public static String bookingStatusLabel(String st) {
        if (st == null) return "";
        return switch (st) {
            case "CONFIRMED" -> "Đã xác nhận";
            case "CANCELLED" -> "Đã hủy";
            case "COMPLETED" -> "Đã hoàn thành";
            default -> st;
        };
    }

    public static String priorityLabel(String pr) {
        if (pr == null) return "";
        return switch (pr) {
            case "LOW" -> "Thấp";
            case "NORMAL" -> "Bình thường";
            case "HIGH" -> "Cao";
            case "URGENT" -> "Khẩn cấp";
            default -> pr;
        };
    }

    public static String maintenanceStatusLabel(String st) {
        if (st == null) return "";
        return switch (st) {
            case "REPORTED" -> "Mới báo hỏng";
            case "ASSIGNED" -> "Đã phân công";
            case "IN_PROGRESS" -> "Đang sửa chữa";
            case "COMPLETED" -> "Đã hoàn thành";
            case "CLOSED" -> "Đã đóng";
            default -> st;
        };
    }

    private static boolean notBlank(String s) {
        return s != null && !s.trim().isEmpty();
    }

    private static String trimToNull(String s, int maxLen) {
        if (s == null) return null;
        String t = s.trim();
        if (t.isEmpty()) return null;
        return t.length() <= maxLen ? t : t.substring(0, maxLen);
    }

    private static String limit(String s, int maxLen) {
        return s.length() <= maxLen ? s : s.substring(0, maxLen);
    }

    private static LocalDate toLocalDate(Date d) {
        return d == null ? null : d.toLocalDate();
    }

    private static Instant toInstant(Timestamp ts) {
        return ts == null ? null : ts.toInstant();
    }
}
