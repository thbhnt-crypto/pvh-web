package vn.edu.thptphanvanhon.backend.modules.notification.service;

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
import vn.edu.thptphanvanhon.backend.modules.notification.dto.MultichannelNotificationDtos.*;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class MultichannelNotificationService {
    public static final String SIMULATION_NOTICE =
            "Kênh SMS và Zalo đang chạy ở chế độ hàng đợi/nhật ký giả lập cục bộ (chưa kết nối nhà mạng hay Zalo OA). Email được gửi qua hàng đợi MailQueue/Mailpit.";
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter VN_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final List<String> ALL_EVENTS = List.of(
            "GRADE_PUBLISHED", "ABSENCE_ALERT", "LIBRARY_OVERDUE", "FEE_DUE", "MEDICAL_VISIT"
    );
    private static final List<String> ALL_CHANNELS = List.of(
            "IN_APP", "EMAIL", "SMS_SIMULATED", "ZALO_SIMULATED"
    );

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final AcademicAccess access;
    private final MailQueue mailQueue;
    private final AuditService audit;

    public MultichannelNotificationService(
            JdbcTemplate jdbc,
            NamedParameterJdbcTemplate namedJdbc,
            AcademicAccess access,
            MailQueue mailQueue,
            AuditService audit) {
        this.jdbc = jdbc;
        this.namedJdbc = namedJdbc;
        this.access = access;
        this.mailQueue = mailQueue;
        this.audit = audit;
    }

    public record DeliveryPage(List<DeliveryDto> items, PageMeta meta) {}

    public NotificationPreferenceDto getPreferences(UserPrincipal p) {
        List<NotificationPreferenceDto> rows = jdbc.query("""
                SELECT u.id AS user_id,
                       COALESCE(np.in_app_enabled, TRUE) AS in_app_enabled,
                       COALESCE(np.email_enabled, TRUE) AS email_enabled,
                       COALESCE(np.sms_enabled, FALSE) AS sms_enabled,
                       COALESCE(np.zalo_enabled, TRUE) AS zalo_enabled,
                       COALESCE(np.notify_grades, TRUE) AS notify_grades,
                       COALESCE(np.notify_attendance, TRUE) AS notify_attendance,
                       COALESCE(np.notify_library, TRUE) AS notify_library,
                       COALESCE(np.notify_fees, TRUE) AS notify_fees,
                       COALESCE(np.notify_health, TRUE) AS notify_health,
                       COALESCE(np.phone_for_sms, u.phone) AS phone_for_sms,
                       COALESCE(np.zalo_contact, u.phone) AS zalo_contact,
                       np.updated_at
                FROM users u
                LEFT JOIN notification_preferences np ON np.user_id = u.id
                WHERE u.id = ?
                """, (rs, i) -> new NotificationPreferenceDto(
                rs.getLong("user_id"),
                rs.getBoolean("in_app_enabled"),
                rs.getBoolean("email_enabled"),
                rs.getBoolean("sms_enabled"),
                rs.getBoolean("zalo_enabled"),
                rs.getBoolean("notify_grades"),
                rs.getBoolean("notify_attendance"),
                rs.getBoolean("notify_library"),
                rs.getBoolean("notify_fees"),
                rs.getBoolean("notify_health"),
                rs.getString("phone_for_sms"),
                rs.getString("zalo_contact"),
                toInstant(rs.getTimestamp("updated_at")),
                SIMULATION_NOTICE
        ), p.getId());
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Không tìm thấy tài khoản người dùng.");
        }
        return rows.getFirst();
    }

    @Transactional
    public NotificationPreferenceDto updatePreferences(UpdateNotificationPreferenceRequest req, UserPrincipal p) {
        NotificationPreferenceDto current = getPreferences(p);
        // Kênh IN_APP luôn bật, không cho phép tắt để bảo đảm nhận thông báo quan trọng/khẩn cấp
        boolean inApp = true;
        boolean email = req != null && req.emailEnabled() != null ? req.emailEnabled() : current.emailEnabled();
        boolean sms = req != null && req.smsEnabled() != null ? req.smsEnabled() : current.smsEnabled();
        boolean zalo = req != null && req.zaloEnabled() != null ? req.zaloEnabled() : current.zaloEnabled();
        boolean grades = req != null && req.notifyGrades() != null ? req.notifyGrades() : current.notifyGrades();
        boolean attendance = req != null && req.notifyAttendance() != null ? req.notifyAttendance() : current.notifyAttendance();
        boolean library = req != null && req.notifyLibrary() != null ? req.notifyLibrary() : current.notifyLibrary();
        boolean fees = req != null && req.notifyFees() != null ? req.notifyFees() : current.notifyFees();
        boolean health = req != null && req.notifyHealth() != null ? req.notifyHealth() : current.notifyHealth();
        String phoneSms = req != null && req.phoneForSms() != null ? trimToNull(req.phoneForSms(), 32) : current.phoneForSms();
        String zaloContact = req != null && req.zaloContact() != null ? trimToNull(req.zaloContact(), 64) : current.zaloContact();

        jdbc.update("""
                INSERT INTO notification_preferences (
                    user_id, in_app_enabled, email_enabled, sms_enabled, zalo_enabled,
                    notify_grades, notify_attendance, notify_library, notify_fees, notify_health,
                    phone_for_sms, zalo_contact, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT (user_id) DO UPDATE SET
                    in_app_enabled = EXCLUDED.in_app_enabled,
                    email_enabled = EXCLUDED.email_enabled,
                    sms_enabled = EXCLUDED.sms_enabled,
                    zalo_enabled = EXCLUDED.zalo_enabled,
                    notify_grades = EXCLUDED.notify_grades,
                    notify_attendance = EXCLUDED.notify_attendance,
                    notify_library = EXCLUDED.notify_library,
                    notify_fees = EXCLUDED.notify_fees,
                    notify_health = EXCLUDED.notify_health,
                    phone_for_sms = EXCLUDED.phone_for_sms,
                    zalo_contact = EXCLUDED.zalo_contact,
                    updated_at = CURRENT_TIMESTAMP
                """, p.getId(), inApp, email, sms, zalo, grades, attendance, library, fees, health, phoneSms, zaloContact);

        audit.record(p.getId().toString(), "USER", "NOTIFICATION_PREF_UPDATED", "NOTIFICATION_PREFERENCE",
                p.getId().toString(), null, null, null, "SUCCESS");
        return getPreferences(p);
    }

    public DeliveryPage listDeliveries(
            String eventType, String channel, String status, Long studentId, int page, int size, UserPrincipal p) {
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Tham số phân trang không hợp lệ.");
        }
        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource();

        boolean schoolWide = isSchoolNotificationViewer(p);
        if (!schoolWide) {
            List<Long> homeroomClasses = findHomeroomClassIds(p);
            if (!homeroomClasses.isEmpty()) {
                where.append("""
                         AND (d.recipient_user_id = :viewerId
                              OR d.student_id IN (
                                  SELECT e.student_id FROM enrollments e
                                  WHERE e.class_id IN (:homeroomClasses) AND e.status = 'STUDYING'
                              ))
                        """);
                params.addValue("viewerId", p.getId());
                params.addValue("homeroomClasses", homeroomClasses);
            } else {
                where.append(" AND d.recipient_user_id = :viewerId ");
                params.addValue("viewerId", p.getId());
            }
        }
        if (eventType != null && !eventType.isBlank()) {
            where.append(" AND d.event_type = :eventType ");
            params.addValue("eventType", eventType.trim().toUpperCase(Locale.ROOT));
        }
        if (channel != null && !channel.isBlank()) {
            where.append(" AND d.channel = :channel ");
            params.addValue("channel", channel.trim().toUpperCase(Locale.ROOT));
        }
        if (status != null && !status.isBlank()) {
            where.append(" AND d.status = :status ");
            params.addValue("status", status.trim().toUpperCase(Locale.ROOT));
        }
        if (studentId != null) {
            where.append(" AND d.student_id = :studentId ");
            params.addValue("studentId", studentId);
        }

        Long totalObj = namedJdbc.queryForObject(
                "SELECT count(*) FROM multichannel_deliveries d " + where, params, Long.class);
        long total = totalObj == null ? 0L : totalObj;

        params.addValue("limit", size);
        params.addValue("offset", (long) (page - 1) * size);
        List<DeliveryDto> items = namedJdbc.query("""
                SELECT d.id, d.dedup_key, d.event_type, d.student_id, st.student_code, su.full_name AS student_name,
                       d.recipient_user_id, ru.full_name AS recipient_name,
                       d.channel, d.destination, d.title, d.body, d.target_path,
                       d.status, d.simulated, d.provider_note, d.created_at, d.sent_at, d.read_at
                FROM multichannel_deliveries d
                JOIN users ru ON ru.id = d.recipient_user_id
                LEFT JOIN students st ON st.id = d.student_id
                LEFT JOIN users su ON su.id = st.id
                """ + where + " ORDER BY d.created_at DESC, d.id DESC LIMIT :limit OFFSET :offset",
                params, (rs, i) -> mapDelivery(rs));

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new DeliveryPage(items, new PageMeta(page, size, total, totalPages));
    }

    @Transactional
    public DeliveryDto markDeliveryRead(Long id, UserPrincipal p) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, recipient_user_id FROM multichannel_deliveries WHERE id = ?", id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "DELIVERY_NOT_FOUND", "Không tìm thấy bản ghi thông báo.");
        }
        Long recipientId = ((Number) rows.getFirst().get("recipient_user_id")).longValue();
        if (!recipientId.equals(p.getId()) && !access.global(p, "principal")) {
            throw new AppException(HttpStatus.FORBIDDEN, "NOTIFICATION_FORBIDDEN",
                    "Bạn không có quyền đánh dấu đã đọc thông báo của người khác.");
        }
        jdbc.update("""
                UPDATE multichannel_deliveries
                SET status = 'READ',
                    read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
                WHERE id = ?
                """, id);
        return jdbc.queryForObject("""
                SELECT d.id, d.dedup_key, d.event_type, d.student_id, st.student_code, su.full_name AS student_name,
                       d.recipient_user_id, ru.full_name AS recipient_name,
                       d.channel, d.destination, d.title, d.body, d.target_path,
                       d.status, d.simulated, d.provider_note, d.created_at, d.sent_at, d.read_at
                FROM multichannel_deliveries d
                JOIN users ru ON ru.id = d.recipient_user_id
                LEFT JOIN students st ON st.id = d.student_id
                LEFT JOIN users su ON su.id = st.id
                WHERE d.id = ?
                """, (rs, i) -> mapDelivery(rs), id);
    }

    @Transactional
    public DispatchResultDto dispatchSchoolEvents(DispatchEventsRequest req, UserPrincipal p) {
        boolean schoolDispatcher = isSchoolDispatcher(p);
        List<Long> homeroomClasses = findHomeroomClassIds(p);
        if (!schoolDispatcher && homeroomClasses.isEmpty()) {
            throw new AppException(HttpStatus.FORBIDDEN, "NOTIFICATION_DISPATCH_FORBIDDEN",
                    "Chỉ Ban Giám hiệu, Giáo vụ, Y tế, Kế toán hoặc GVCN mới được phát thông báo sự kiện đa kênh.");
        }

        Long targetClassId = req != null ? req.classId() : null;
        if (!schoolDispatcher) {
            if (targetClassId != null && !homeroomClasses.contains(targetClassId)) {
                throw new AppException(HttpStatus.FORBIDDEN, "NOTIFICATION_CLASS_FORBIDDEN",
                        "GVCN chỉ được phát thông báo cho lớp mình chủ nhiệm.");
            }
        }
        List<Long> scopedClassIds = targetClassId != null
                ? List.of(targetClassId)
                : (schoolDispatcher ? List.of() : homeroomClasses);

        Set<String> requestedEvents = new LinkedHashSet<>();
        if (req == null || req.eventTypes() == null || req.eventTypes().isEmpty()) {
            requestedEvents.addAll(ALL_EVENTS);
        } else {
            for (String ev : req.eventTypes()) {
                if (ev == null || ev.isBlank()) continue;
                String norm = ev.trim().toUpperCase(Locale.ROOT);
                if (!ALL_EVENTS.contains(norm)) {
                    throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EVENT_TYPE",
                            "Loại sự kiện thông báo không hợp lệ: " + ev);
                }
                requestedEvents.add(norm);
            }
            if (requestedEvents.isEmpty()) requestedEvents.addAll(ALL_EVENTS);
        }

        Long currentYearId = findCurrentAcademicYearId();
        int created = 0;
        int skippedDup = 0;
        int skippedOpt = 0;
        Map<String, Integer> byChannel = new LinkedHashMap<>();
        for (String ch : ALL_CHANNELS) byChannel.put(ch, 0);

        if (currentYearId != null && requestedEvents.contains("GRADE_PUBLISHED")) {
            List<Map<String, Object>> gradeEvents = queryGradePublishedEvents(currentYearId, scopedClassIds);
            for (Map<String, Object> ev : gradeEvents) {
                Long assessmentId = ((Number) ev.get("assessment_id")).longValue();
                Long stuId = ((Number) ev.get("student_id")).longValue();
                String stuName = String.valueOf(ev.get("student_name"));
                String subjName = String.valueOf(ev.get("subject_name"));
                String title = "Công bố điểm môn " + subjName;
                String body = "Học sinh " + stuName + " đã có cột điểm mới môn " + subjName
                        + " (" + ev.get("assessment_title") + "). Phụ huynh vui lòng đăng nhập cổng trường để xem chi tiết.";
                DispatchResultDto r = dispatchParentEventInternal(
                        "GRADE_PUBLISHED", "GRADE_PUBLISHED:A:" + assessmentId + ":S:" + stuId,
                        stuId, title, body, "/portal/so-diem");
                created += r.createdCount();
                skippedDup += r.skippedDuplicateCount();
                skippedOpt += r.skippedOptOutCount();
                mergeChannelCounts(byChannel, r.byChannel());
            }
        }

        if (currentYearId != null && requestedEvents.contains("ABSENCE_ALERT")) {
            List<Map<String, Object>> absEvents = queryAbsenceEvents(currentYearId, scopedClassIds);
            for (Map<String, Object> ev : absEvents) {
                Long recId = ((Number) ev.get("record_id")).longValue();
                Long stuId = ((Number) ev.get("student_id")).longValue();
                String stuName = String.valueOf(ev.get("student_name"));
                String dateStr = formatDateObj(ev.get("session_date"));
                String stLabel = "UNEXCUSED_ABSENCE".equals(ev.get("status")) ? "vắng không phép" : "vắng có phép";
                String title = "Thông báo chuyên cần ngày " + dateStr;
                String body = "Học sinh " + stuName + " được ghi nhận " + stLabel + " ngày " + dateStr
                        + " (" + ("AFTERNOON".equals(ev.get("session_type")) ? "buổi chiều" : "buổi sáng") + ").";
                DispatchResultDto r = dispatchParentEventInternal(
                        "ABSENCE_ALERT", "ABSENCE_ALERT:R:" + recId + ":S:" + stuId,
                        stuId, title, body, "/portal/diem-danh");
                created += r.createdCount();
                skippedDup += r.skippedDuplicateCount();
                skippedOpt += r.skippedOptOutCount();
                mergeChannelCounts(byChannel, r.byChannel());
            }
        }

        if (requestedEvents.contains("LIBRARY_OVERDUE")) {
            List<Map<String, Object>> overdueEvents = queryLibraryOverdueEvents(currentYearId, scopedClassIds);
            for (Map<String, Object> ev : overdueEvents) {
                Long loanId = ((Number) ev.get("loan_id")).longValue();
                Long stuId = ((Number) ev.get("student_id")).longValue();
                String stuName = String.valueOf(ev.get("student_name"));
                String bookTitle = String.valueOf(ev.get("book_title"));
                int lateDays = ev.get("late_days") == null ? 0 : ((Number) ev.get("late_days")).intValue();
                String title = "Nhắc sách thư viện quá hạn";
                String body = "Học sinh " + stuName + " có cuốn sách \"" + bookTitle + "\" quá hạn " + lateDays
                        + " ngày. Vui lòng nhắc học sinh hoàn trả sách tại thư viện trường.";
                DispatchResultDto r = dispatchParentEventInternal(
                        "LIBRARY_OVERDUE", "LIBRARY_OVERDUE:L:" + loanId + ":S:" + stuId,
                        stuId, title, body, "/portal/thu-vien");
                created += r.createdCount();
                skippedDup += r.skippedDuplicateCount();
                skippedOpt += r.skippedOptOutCount();
                mergeChannelCounts(byChannel, r.byChannel());
            }
        }

        if (currentYearId != null && requestedEvents.contains("FEE_DUE")) {
            List<Map<String, Object>> feeEvents = queryFeeDueEvents(currentYearId, scopedClassIds);
            for (Map<String, Object> ev : feeEvents) {
                Long invId = ((Number) ev.get("invoice_id")).longValue();
                Long stuId = ((Number) ev.get("student_id")).longValue();
                String stuName = String.valueOf(ev.get("student_name"));
                long remaining = ((Number) ev.get("remaining_vnd")).longValue();
                String dueStr = formatDateObj(ev.get("due_date"));
                String title = "Nhắc khoản thu học phí (minh họa)";
                String body = "Học sinh " + stuName + " còn khoản thu minh họa chưa hoàn tất: "
                        + String.format(Locale.US, "%,d", remaining).replace(',', '.') + " đ (hạn " + dueStr
                        + "). Hệ thống chỉ ghi nhận thủ công tại phòng Tài vụ, không thanh toán trực tuyến.";
                DispatchResultDto r = dispatchParentEventInternal(
                        "FEE_DUE", "FEE_DUE:INV:" + invId + ":S:" + stuId,
                        stuId, title, body, "/portal/khoan-thu");
                created += r.createdCount();
                skippedDup += r.skippedDuplicateCount();
                skippedOpt += r.skippedOptOutCount();
                mergeChannelCounts(byChannel, r.byChannel());
            }
        }

        if (requestedEvents.contains("MEDICAL_VISIT")) {
            List<Map<String, Object>> medEvents = queryMedicalVisitEvents(scopedClassIds);
            for (Map<String, Object> ev : medEvents) {
                Long visitId = ((Number) ev.get("visit_id")).longValue();
                Long stuId = ((Number) ev.get("student_id")).longValue();
                String stuName = String.valueOf(ev.get("student_name"));
                String symptoms = String.valueOf(ev.get("symptoms"));
                boolean sentHome = Boolean.TRUE.equals(ev.get("sent_home"));
                String title = sentHome ? "Thông báo y tế: học sinh cần đón về nghỉ ngơi" : "Thông báo lượt chăm sóc tại phòng y tế";
                String body = "Học sinh " + stuName + " đã đến phòng y tế với biểu hiện: " + symptoms
                        + (sentHome ? ". Cán bộ y tế đề nghị phụ huynh liên hệ đón học sinh về nghỉ ngơi." : ". Đã được cán bộ y tế xử lý ban đầu.");
                DispatchResultDto r = dispatchParentEventInternal(
                        "MEDICAL_VISIT", "MEDICAL_VISIT:V:" + visitId + ":S:" + stuId,
                        stuId, title, body, "/portal/y-te");
                created += r.createdCount();
                skippedDup += r.skippedDuplicateCount();
                skippedOpt += r.skippedOptOutCount();
                mergeChannelCounts(byChannel, r.byChannel());
            }
        }

        audit.record(p.getId().toString(), "USER", "MULTICHANNEL_EVENTS_DISPATCHED", "NOTIFICATION_DISPATCH",
                String.join(",", requestedEvents), null, null, null, "SUCCESS");
        return new DispatchResultDto(created, skippedDup, skippedOpt, byChannel, SIMULATION_NOTICE);
    }

    /**
     * Reusable programmatic dispatcher invoked by School Health (MEDICAL_VISIT)
     * and Tuition Fees (FEE_DUE reminder). Guarantees dedup_key uniqueness and respects user preferences.
     */
    @Transactional
    public DispatchResultDto dispatchParentEvent(
            String eventType, String dedupBaseKey, Long studentId, String title, String body, String targetPath) {
        return dispatchParentEventInternal(eventType, dedupBaseKey, studentId, title, body, targetPath);
    }

    private DispatchResultDto dispatchParentEventInternal(
            String eventType, String dedupBaseKey, Long studentId, String title, String body, String targetPath) {
        List<RecipientTarget> recipients = resolveParentRecipients(studentId);
        int created = 0;
        int skippedDup = 0;
        int skippedOpt = 0;
        Map<String, Integer> byChannel = new LinkedHashMap<>();
        for (String ch : ALL_CHANNELS) byChannel.put(ch, 0);

        String safeTitle = limit(title, 200);
        String safeBody = limit(body, 2000);
        String safePath = limit(targetPath == null ? "/portal" : targetPath, 300);
        // Nội dung kênh ngoài (Email/SMS/Zalo) không chứa chi tiết sức khỏe, điểm số hay số tiền nợ cụ thể
        String externalTitle = limit("Thông báo từ Trường THPT Phan Văn Hớn: " + eventTypeLabel(eventType), 200);
        String externalBody = limit("Nhà trường có thông báo mới (" + eventTypeLabel(eventType)
                + "). Vui lòng đăng nhập Cổng nội bộ Trường THPT Phan Văn Hớn để xem chi tiết.", 2000);
        boolean urgentInApp = "MEDICAL_VISIT".equals(eventType) || "ABSENCE_ALERT".equals(eventType);

        for (RecipientTarget rec : recipients) {
            boolean eventEnabled = isEventEnabled(rec, eventType);
            if (!eventEnabled && !urgentInApp) {
                skippedOpt++;
                continue;
            }
            for (String channel : ALL_CHANNELS) {
                boolean isInApp = "IN_APP".equals(channel);
                if (!isInApp && (!eventEnabled || !isChannelEnabled(rec, channel))) {
                    skippedOpt++;
                    continue;
                }
                String dedupKey = limit(dedupBaseKey + ":U:" + rec.userId() + ":CH:" + channel, 200);
                String destination = resolveDestination(rec, channel);
                boolean simulated = "SMS_SIMULATED".equals(channel) || "ZALO_SIMULATED".equals(channel);
                String status = simulated ? "DELIVERED_SIMULATED" : "SENT";
                String channelTitle = isInApp ? safeTitle : externalTitle;
                String channelBody = isInApp ? safeBody : externalBody;
                String providerNote = switch (channel) {
                    case "IN_APP" -> "Thông báo trực tiếp trong cổng nhà trường";
                    case "EMAIL" -> "Đã xếp hàng đợi email (MailQueue / Mailpit — nội dung rút gọn bảo mật)";
                    case "SMS_SIMULATED" -> "Hàng đợi SMS giả lập cục bộ — nội dung rút gọn bảo mật, chưa kết nối nhà mạng";
                    case "ZALO_SIMULATED" -> "Hàng đợi Zalo OA giả lập cục bộ — nội dung rút gọn bảo mật, chưa kết nối Zalo OA";
                    default -> "";
                };

                List<Long> inserted = jdbc.query("""
                        INSERT INTO multichannel_deliveries (
                            dedup_key, event_type, student_id, recipient_user_id, channel, destination,
                            title, body, target_path, status, simulated, provider_note, sent_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                        ON CONFLICT (dedup_key) DO NOTHING
                        RETURNING id
                        """, (rs, i) -> rs.getLong(1),
                        dedupKey, eventType, studentId, rec.userId(), channel, destination,
                        channelTitle, channelBody, safePath, status, simulated, providerNote);

                if (inserted.isEmpty()) {
                    skippedDup++;
                    continue;
                }

                if (isInApp) {
                    createInAppInboxRecord(inserted.getFirst(), rec.userId(), channelTitle, channelBody, safePath);
                } else if ("EMAIL".equals(channel) && rec.email() != null && !rec.email().isBlank()) {
                    mailQueue.enqueue(
                            rec.email(),
                            channelTitle,
                            channelBody + "\n\nTrân trọng,\nTrường THPT Phan Văn Hớn.",
                            Duration.ofDays(2));
                }

                created++;
                byChannel.merge(channel, 1, Integer::sum);
            }
        }
        return new DispatchResultDto(created, skippedDup, skippedOpt, byChannel, SIMULATION_NOTICE);
    }

    public NotificationStatsDto getStats(Long classId, UserPrincipal p) {
        boolean schoolWide = isSchoolNotificationViewer(p);
        List<Long> homeroomClasses = findHomeroomClassIds(p);
        if (!schoolWide && homeroomClasses.isEmpty()) {
            throw new AppException(HttpStatus.FORBIDDEN, "NOTIFICATION_STATS_FORBIDDEN",
                    "Bạn không có quyền xem thống kê thông báo đa kênh.");
        }
        if (!schoolWide && classId != null && !homeroomClasses.contains(classId)) {
            throw new AppException(HttpStatus.FORBIDDEN, "NOTIFICATION_CLASS_FORBIDDEN",
                    "GVCN chỉ được xem thống kê thông báo của lớp mình chủ nhiệm.");
        }

        StringBuilder where = new StringBuilder(" WHERE 1=1 ");
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (classId != null) {
            where.append("""
                     AND d.student_id IN (
                         SELECT e.student_id FROM enrollments e WHERE e.class_id = :classId AND e.status = 'STUDYING'
                     )
                    """);
            params.addValue("classId", classId);
        } else if (!schoolWide) {
            where.append("""
                     AND d.student_id IN (
                         SELECT e.student_id FROM enrollments e WHERE e.class_id IN (:homeroomClasses) AND e.status = 'STUDYING'
                     )
                    """);
            params.addValue("homeroomClasses", homeroomClasses);
        }

        Map<String, long[]> chMap = new LinkedHashMap<>();
        for (String ch : ALL_CHANNELS) chMap.put(ch, new long[]{0L, 0L});
        namedJdbc.query(
                "SELECT d.channel, count(*) AS total, count(*) FILTER (WHERE d.status = 'READ' OR d.read_at IS NOT NULL) AS read_cnt "
                        + "FROM multichannel_deliveries d " + where + " GROUP BY d.channel",
                params,
                rs -> {
                    chMap.put(rs.getString("channel"), new long[]{rs.getLong("total"), rs.getLong("read_cnt")});
                });

        List<ChannelStatItem> byChannel = new ArrayList<>();
        long totalSent = 0;
        long totalRead = 0;
        for (var entry : chMap.entrySet()) {
            long t = entry.getValue()[0];
            long r = entry.getValue()[1];
            totalSent += t;
            totalRead += r;
            boolean sim = "SMS_SIMULATED".equals(entry.getKey()) || "ZALO_SIMULATED".equals(entry.getKey());
            byChannel.add(new ChannelStatItem(
                    entry.getKey(), channelLabel(entry.getKey()), sim, t, r, ratePercent(r, t)));
        }

        Map<String, long[]> evMap = new LinkedHashMap<>();
        for (String ev : ALL_EVENTS) evMap.put(ev, new long[]{0L, 0L});
        namedJdbc.query(
                "SELECT d.event_type, count(*) AS total, count(*) FILTER (WHERE d.status = 'READ' OR d.read_at IS NOT NULL) AS read_cnt "
                        + "FROM multichannel_deliveries d " + where + " GROUP BY d.event_type",
                params,
                rs -> {
                    evMap.put(rs.getString("event_type"), new long[]{rs.getLong("total"), rs.getLong("read_cnt")});
                });

        List<EventStatItem> byEventType = new ArrayList<>();
        for (var entry : evMap.entrySet()) {
            long t = entry.getValue()[0];
            long r = entry.getValue()[1];
            byEventType.add(new EventStatItem(
                    entry.getKey(), eventTypeLabel(entry.getKey()), t, r, ratePercent(r, t)));
        }

        return new NotificationStatsDto(
                totalSent, totalRead, ratePercent(totalRead, totalSent), byChannel, byEventType, SIMULATION_NOTICE);
    }

    private void createInAppInboxRecord(Long deliveryId, Long recipientId, String title, String body, String targetPath) {
        UUID eventId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO outbox_events (id, created_at, event_type, aggregate_type, aggregate_id, payload, status, retry_count)
                VALUES (?, CURRENT_TIMESTAMP, 'M9_MULTICHANNEL', 'MULTICHANNEL_DELIVERY', ?, '{}'::jsonb, 'SENT', 0)
                """, eventId, deliveryId.toString());
        jdbc.update("INSERT INTO notification_event_receipts (event_id) VALUES (?) ON CONFLICT DO NOTHING", eventId);
        jdbc.update("""
                INSERT INTO notifications (event_id, recipient_id, title, body, target_path, created_at)
                VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT (event_id, recipient_id) DO NOTHING
                """, eventId, recipientId, title, body, targetPath);
    }

    private record RecipientTarget(
            Long userId,
            String email,
            String phone,
            boolean inAppEnabled,
            boolean emailEnabled,
            boolean smsEnabled,
            boolean zaloEnabled,
            boolean notifyGrades,
            boolean notifyAttendance,
            boolean notifyLibrary,
            boolean notifyFees,
            boolean notifyHealth,
            String phoneForSms,
            String zaloContact
    ) {}

    private List<RecipientTarget> resolveParentRecipients(Long studentId) {
        List<RecipientTarget> guardians = jdbc.query("""
                SELECT u.id, u.email, u.phone,
                       COALESCE(np.in_app_enabled, TRUE) AS in_app_enabled,
                       COALESCE(np.email_enabled, TRUE) AS email_enabled,
                       COALESCE(np.sms_enabled, FALSE) AS sms_enabled,
                       COALESCE(np.zalo_enabled, TRUE) AS zalo_enabled,
                       COALESCE(np.notify_grades, TRUE) AS notify_grades,
                       COALESCE(np.notify_attendance, TRUE) AS notify_attendance,
                       COALESCE(np.notify_library, TRUE) AS notify_library,
                       COALESCE(np.notify_fees, TRUE) AS notify_fees,
                       COALESCE(np.notify_health, TRUE) AS notify_health,
                       COALESCE(np.phone_for_sms, u.phone) AS phone_for_sms,
                       COALESCE(np.zalo_contact, u.phone) AS zalo_contact
                FROM guardian_student_links gsl
                JOIN guardians g ON g.id = gsl.guardian_id
                JOIN users u ON u.id = g.user_id
                LEFT JOIN notification_preferences np ON np.user_id = u.id
                WHERE gsl.student_id = ? AND gsl.status = 'VERIFIED' AND u.status = 'ACTIVE'
                ORDER BY u.id
                """, (rs, i) -> mapRecipient(rs), studentId);
        if (!guardians.isEmpty()) {
            return guardians;
        }
        return jdbc.query("""
                SELECT u.id, u.email, u.phone,
                       COALESCE(np.in_app_enabled, TRUE) AS in_app_enabled,
                       COALESCE(np.email_enabled, TRUE) AS email_enabled,
                       COALESCE(np.sms_enabled, FALSE) AS sms_enabled,
                       COALESCE(np.zalo_enabled, TRUE) AS zalo_enabled,
                       COALESCE(np.notify_grades, TRUE) AS notify_grades,
                       COALESCE(np.notify_attendance, TRUE) AS notify_attendance,
                       COALESCE(np.notify_library, TRUE) AS notify_library,
                       COALESCE(np.notify_fees, TRUE) AS notify_fees,
                       COALESCE(np.notify_health, TRUE) AS notify_health,
                       COALESCE(np.phone_for_sms, u.phone) AS phone_for_sms,
                       COALESCE(np.zalo_contact, u.phone) AS zalo_contact
                FROM users u
                LEFT JOIN notification_preferences np ON np.user_id = u.id
                WHERE u.id = ? AND u.status = 'ACTIVE'
                """, (rs, i) -> mapRecipient(rs), studentId);
    }

    private static RecipientTarget mapRecipient(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new RecipientTarget(
                rs.getLong("id"),
                rs.getString("email"),
                rs.getString("phone"),
                rs.getBoolean("in_app_enabled"),
                rs.getBoolean("email_enabled"),
                rs.getBoolean("sms_enabled"),
                rs.getBoolean("zalo_enabled"),
                rs.getBoolean("notify_grades"),
                rs.getBoolean("notify_attendance"),
                rs.getBoolean("notify_library"),
                rs.getBoolean("notify_fees"),
                rs.getBoolean("notify_health"),
                rs.getString("phone_for_sms"),
                rs.getString("zalo_contact")
        );
    }

    private static boolean isEventEnabled(RecipientTarget rec, String eventType) {
        return switch (eventType) {
            case "GRADE_PUBLISHED" -> rec.notifyGrades();
            case "ABSENCE_ALERT" -> rec.notifyAttendance();
            case "LIBRARY_OVERDUE" -> rec.notifyLibrary();
            case "FEE_DUE" -> rec.notifyFees();
            case "MEDICAL_VISIT" -> rec.notifyHealth();
            default -> true;
        };
    }

    private static boolean isChannelEnabled(RecipientTarget rec, String channel) {
        return switch (channel) {
            case "IN_APP" -> rec.inAppEnabled();
            case "EMAIL" -> rec.emailEnabled();
            case "SMS_SIMULATED" -> rec.smsEnabled();
            case "ZALO_SIMULATED" -> rec.zaloEnabled();
            default -> false;
        };
    }

    private static String resolveDestination(RecipientTarget rec, String channel) {
        return switch (channel) {
            case "IN_APP" -> "user:" + rec.userId();
            case "EMAIL" -> rec.email() != null ? rec.email() : "";
            case "SMS_SIMULATED" -> rec.phoneForSms() != null ? rec.phoneForSms() : (rec.phone() != null ? rec.phone() : "");
            case "ZALO_SIMULATED" -> rec.zaloContact() != null ? rec.zaloContact() : (rec.phone() != null ? rec.phone() : "");
            default -> "";
        };
    }

    private List<Map<String, Object>> queryGradePublishedEvents(Long yearId, List<Long> scopedClassIds) {
        MapSqlParameterSource params = new MapSqlParameterSource("yearId", yearId);
        String classFilter = "";
        if (!scopedClassIds.isEmpty()) {
            classFilter = " AND a.class_id IN (:classIds) ";
            params.addValue("classIds", scopedClassIds);
        }
        return namedJdbc.queryForList("""
                SELECT DISTINCT a.id AS assessment_id, sc.student_id, u.full_name AS student_name,
                       sub.name AS subject_name, COALESCE(a.title, a.assessment_type) AS assessment_title
                FROM assessments a
                JOIN terms t ON t.id = a.term_id
                JOIN subjects sub ON sub.id = a.subject_id
                JOIN scores sc ON sc.assessment_id = a.id AND sc.attempt = 1
                JOIN users u ON u.id = sc.student_id
                WHERE t.academic_year_id = :yearId AND a.is_published = TRUE
                """ + classFilter + " ORDER BY a.id DESC, sc.student_id ASC LIMIT 120", params);
    }

    private List<Map<String, Object>> queryAbsenceEvents(Long yearId, List<Long> scopedClassIds) {
        MapSqlParameterSource params = new MapSqlParameterSource("yearId", yearId);
        String classFilter = "";
        if (!scopedClassIds.isEmpty()) {
            classFilter = " AND s.class_id IN (:classIds) ";
            params.addValue("classIds", scopedClassIds);
        }
        return namedJdbc.queryForList("""
                SELECT r.id AS record_id, r.student_id, u.full_name AS student_name,
                       s.session_date, s.session_type, r.status
                FROM attendance_records r
                JOIN attendance_sessions s ON s.id = r.session_id
                JOIN classes c ON c.id = s.class_id
                JOIN users u ON u.id = r.student_id
                WHERE c.academic_year_id = :yearId
                  AND r.status IN ('EXCUSED_ABSENCE', 'UNEXCUSED_ABSENCE')
                """ + classFilter + " ORDER BY s.session_date DESC, r.id DESC LIMIT 120", params);
    }

    private List<Map<String, Object>> queryLibraryOverdueEvents(Long yearId, List<Long> scopedClassIds) {
        MapSqlParameterSource params = new MapSqlParameterSource();
        String classFilter = "";
        if (!scopedClassIds.isEmpty()) {
            classFilter = " AND EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = lc.user_id AND e.class_id IN (:classIds) AND e.status = 'STUDYING') ";
            params.addValue("classIds", scopedClassIds);
        } else if (yearId != null) {
            classFilter = " AND EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = lc.user_id AND e.academic_year_id = :yearId AND e.status = 'STUDYING') ";
            params.addValue("yearId", yearId);
        }
        return namedJdbc.queryForList("""
                SELECT l.id AS loan_id, lc.user_id AS student_id, u.full_name AS student_name,
                       bt.title AS book_title, l.late_days
                FROM loans l
                JOIN library_cards lc ON lc.id = l.card_id
                JOIN students st ON st.id = lc.user_id
                JOIN users u ON u.id = st.id
                JOIN book_copies bc ON bc.id = l.copy_id
                JOIN book_titles bt ON bt.id = bc.title_id
                WHERE l.status = 'OVERDUE'
                """ + classFilter + " ORDER BY l.due_at ASC, l.id ASC LIMIT 120", params);
    }

    private List<Map<String, Object>> queryFeeDueEvents(Long yearId, List<Long> scopedClassIds) {
        MapSqlParameterSource params = new MapSqlParameterSource("yearId", yearId);
        String classFilter = "";
        if (!scopedClassIds.isEmpty()) {
            classFilter = " AND fi.class_id IN (:classIds) ";
            params.addValue("classIds", scopedClassIds);
        }
        return namedJdbc.queryForList("""
                SELECT fi.id AS invoice_id, fi.student_id, u.full_name AS student_name,
                       (fi.payable_amount_vnd - fi.paid_amount_vnd) AS remaining_vnd, fi.due_date
                FROM fee_invoices fi
                JOIN users u ON u.id = fi.student_id
                WHERE fi.academic_year_id = :yearId
                  AND fi.status IN ('UNPAID', 'PARTIAL', 'OVERDUE')
                  AND fi.payable_amount_vnd > fi.paid_amount_vnd
                """ + classFilter + " ORDER BY fi.due_date ASC, fi.id ASC LIMIT 120", params);
    }

    private List<Map<String, Object>> queryMedicalVisitEvents(List<Long> scopedClassIds) {
        MapSqlParameterSource params = new MapSqlParameterSource();
        String classFilter = "";
        if (!scopedClassIds.isEmpty()) {
            classFilter = " AND v.class_id IN (:classIds) ";
            params.addValue("classIds", scopedClassIds);
        }
        return namedJdbc.queryForList("""
                SELECT v.id AS visit_id, v.student_id, u.full_name AS student_name,
                       v.symptoms, v.sent_home
                FROM medical_room_visits v
                JOIN users u ON u.id = v.student_id
                WHERE (v.notified_guardian = TRUE OR v.sent_home = TRUE)
                """ + classFilter + " ORDER BY v.visit_time DESC, v.id DESC LIMIT 120", params);
    }

    private boolean isSchoolNotificationViewer(UserPrincipal p) {
        return access.global(p, "principal", "giao_vu")
                || access.role(p, "y_te", "ke_toan", "van_phong", "giam_thi");
    }

    private boolean isSchoolDispatcher(UserPrincipal p) {
        return access.global(p, "principal", "giao_vu")
                || access.role(p, "y_te", "ke_toan");
    }

    private List<Long> findHomeroomClassIds(UserPrincipal p) {
        if (!access.role(p, "gv_chunhiem")) return List.of();
        return jdbc.queryForList(
                "SELECT id FROM classes WHERE homeroom_teacher_id = ?", Long.class, p.getId());
    }

    private Long findCurrentAcademicYearId() {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM academic_years WHERE is_current = TRUE ORDER BY id DESC LIMIT 1", Long.class);
        if (!ids.isEmpty()) return ids.getFirst();
        ids = jdbc.queryForList("SELECT id FROM academic_years ORDER BY start_date DESC LIMIT 1", Long.class);
        return ids.isEmpty() ? null : ids.getFirst();
    }

    private static DeliveryDto mapDelivery(java.sql.ResultSet rs) throws java.sql.SQLException {
        String ev = rs.getString("event_type");
        String ch = rs.getString("channel");
        String st = rs.getString("status");
        Long studentId = rs.getObject("student_id") == null ? null : rs.getLong("student_id");
        return new DeliveryDto(
                rs.getLong("id"),
                rs.getString("dedup_key"),
                ev,
                eventTypeLabel(ev),
                studentId,
                rs.getString("student_code"),
                rs.getString("student_name"),
                rs.getLong("recipient_user_id"),
                rs.getString("recipient_name"),
                ch,
                channelLabel(ch),
                rs.getString("destination"),
                rs.getString("title"),
                rs.getString("body"),
                rs.getString("target_path"),
                st,
                statusLabel(st),
                rs.getBoolean("simulated"),
                rs.getString("provider_note"),
                toInstant(rs.getTimestamp("created_at")),
                toInstant(rs.getTimestamp("sent_at")),
                toInstant(rs.getTimestamp("read_at"))
        );
    }

    public static String channelLabel(String channel) {
        if (channel == null) return "";
        return switch (channel) {
            case "IN_APP" -> "Trong hệ thống";
            case "EMAIL" -> "Email (Mailpit)";
            case "SMS_SIMULATED" -> "SMS (giả lập)";
            case "ZALO_SIMULATED" -> "Zalo OA (giả lập)";
            default -> channel;
        };
    }

    public static String eventTypeLabel(String eventType) {
        if (eventType == null) return "";
        return switch (eventType) {
            case "GRADE_PUBLISHED" -> "Công bố điểm mới";
            case "ABSENCE_ALERT" -> "Cảnh báo vắng học";
            case "LIBRARY_OVERDUE" -> "Sách thư viện quá hạn";
            case "FEE_DUE" -> "Nhắc khoản thu đến hạn";
            case "MEDICAL_VISIT" -> "Thông báo phòng y tế";
            case "SCHOOL_NOTICE" -> "Thông báo chung nhà trường";
            default -> eventType;
        };
    }

    public static String statusLabel(String status) {
        if (status == null) return "";
        return switch (status) {
            case "QUEUED" -> "Đang chờ gửi";
            case "SENT" -> "Đã gửi";
            case "DELIVERED_SIMULATED" -> "Đã ghi nhật ký giả lập";
            case "READ" -> "Đã đọc";
            case "SKIPPED_OPT_OUT" -> "Bỏ qua theo tùy chọn";
            case "FAILED" -> "Gửi thất bại";
            default -> status;
        };
    }

    private static void mergeChannelCounts(Map<String, Integer> target, Map<String, Integer> delta) {
        if (delta == null) return;
        delta.forEach((k, v) -> target.merge(k, v, Integer::sum));
    }

    private static double ratePercent(long part, long total) {
        if (total <= 0) return 0.0;
        return Math.round(part * 1000.0 / total) / 10.0;
    }

    private static Instant toInstant(Timestamp ts) {
        return ts == null ? null : ts.toInstant();
    }

    private static String formatDateObj(Object o) {
        if (o instanceof java.sql.Date d) return d.toLocalDate().format(VN_DATE);
        if (o instanceof LocalDate d) return d.format(VN_DATE);
        return o == null ? "" : o.toString();
    }

    private static String trimToNull(String s, int maxLen) {
        if (s == null) return null;
        String t = s.trim();
        if (t.isEmpty()) return null;
        return t.length() <= maxLen ? t : t.substring(0, maxLen);
    }

    private static String limit(String s, int maxLen) {
        if (s == null) return "";
        return s.length() <= maxLen ? s : s.substring(0, maxLen);
    }
}
