package vn.edu.thptphanvanhon.backend.modules.fee;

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
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.fee.FeeDtos.*;
import vn.edu.thptphanvanhon.backend.modules.notification.dto.MultichannelNotificationDtos.DispatchResultDto;
import vn.edu.thptphanvanhon.backend.modules.notification.service.MultichannelNotificationService;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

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
public class FeeService {
    public static final String ILLUSTRATIVE_NOTE =
            "Học phí công lập được miễn theo Nghị quyết 217/2025/QH15 (0 đ). Các khoản BHYT & dịch vụ là số tiền minh họa (cần kế toán xác nhận) — hệ thống chỉ ghi nhận thủ công, không thực hiện thanh toán trực tuyến.";
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter VN_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final Set<String> VALID_GROUPS = Set.of("TUITION", "INSURANCE", "SHARED_SERVICE", "VOLUNTARY");
    private static final Set<String> VALID_EXEMPTIONS = Set.of("NONE", "EXEMPT_100", "REDUCE_70", "REDUCE_50");
    private static final Set<String> VALID_PAY_METHODS = Set.of("CASH", "BANK_TRANSFER_RECORDED");

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final AcademicAccess access;
    private final AuditService audit;
    private final MultichannelNotificationService notifications;

    public FeeService(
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

    public record InvoicePage(List<FeeInvoiceDto> items, PageMeta meta) {}

    public List<FeeCategoryDto> listCategories(Long academicYearId, UserPrincipal p) {
        Long yearId = academicYearId != null ? academicYearId : findCurrentAcademicYearId();
        if (yearId == null) {
            return jdbc.query("""
                    SELECT fc.id, fc.code, fc.academic_year_id, ay.name AS year_name, fc.name,
                           fc.fee_group, fc.amount_vnd, fc.due_date, fc.is_mandatory, fc.is_illustrative,
                           fc.description, fc.status, fc.version, fc.created_at
                    FROM fee_categories fc
                    JOIN academic_years ay ON ay.id = fc.academic_year_id
                    ORDER BY fc.academic_year_id DESC, fc.is_mandatory DESC, fc.id ASC
                    """, (rs, i) -> mapCategory(rs));
        }
        return jdbc.query("""
                SELECT fc.id, fc.code, fc.academic_year_id, ay.name AS year_name, fc.name,
                       fc.fee_group, fc.amount_vnd, fc.due_date, fc.is_mandatory, fc.is_illustrative,
                       fc.description, fc.status, fc.version, fc.created_at
                FROM fee_categories fc
                JOIN academic_years ay ON ay.id = fc.academic_year_id
                WHERE fc.academic_year_id = ?
                ORDER BY fc.academic_year_id DESC, fc.is_mandatory DESC, fc.id ASC
                """, (rs, i) -> mapCategory(rs), yearId);
    }

    @Transactional
    public FeeCategoryDto createCategory(CreateFeeCategoryRequest req, UserPrincipal p) {
        requireFeeManager(p);
        if (req == null || !notBlank(req.name()) || !notBlank(req.feeGroup())
                || req.amountVnd() == null || req.amountVnd() < 0 || req.dueDate() == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_FEE_DATA",
                    "Vui lòng nhập đầy đủ tên khoản thu, nhóm khoản thu, số tiền minh họa (>= 0) và hạn nộp.");
        }
        String group = req.feeGroup().trim().toUpperCase(Locale.ROOT);
        if (!VALID_GROUPS.contains(group)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_FEE_DATA", "Nhóm khoản thu không hợp lệ: " + group);
        }
        Long yearId = req.academicYearId() != null ? req.academicYearId() : findCurrentAcademicYearId();
        String code = notBlank(req.code())
                ? req.code().trim().toUpperCase(Locale.ROOT)
                : ("KT-" + group + "-" + System.currentTimeMillis() % 1000000);
        boolean mandatory = req.isMandatory() != null ? req.isMandatory() : !"VOLUNTARY".equals(group);

        Long dup = jdbc.queryForObject(
                "SELECT count(*) FROM fee_categories WHERE academic_year_id = ? AND code = ?",
                Long.class, yearId, code);
        if (dup != null && dup > 0) {
            throw new AppException(HttpStatus.CONFLICT, "FEE_CATEGORY_DUPLICATE",
                    "Mã khoản thu '" + code + "' đã tồn tại trong năm học này.");
        }

        Long id = jdbc.queryForObject("""
                INSERT INTO fee_categories (
                    code, academic_year_id, name, fee_group, amount_vnd, due_date,
                    is_mandatory, is_illustrative, description, status, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, ?, 'ACTIVE', ?)
                RETURNING id
                """, Long.class,
                limit(code, 64), yearId, limit(req.name().trim(), 200), group, req.amountVnd(),
                req.dueDate(), mandatory, trimToNull(req.description(), 500), p.getId());

        audit.record(p.getId().toString(), "USER", "FEE_CATEGORY_CREATED", "FEE_CATEGORY",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getCategoryById(id);
    }

    @Transactional
    public FeeCategoryDto updateCategory(Long id, UpdateFeeCategoryRequest req, UserPrincipal p) {
        requireFeeManager(p);
        FeeCategoryDto cur = getCategoryById(id);
        if (req == null) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_FEE_DATA", "Thiếu thông tin cập nhật khoản thu.");
        }
        if (req.version() != null && !req.version().equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "VERSION_CONFLICT",
                    "Khoản thu đã được thay đổi ở phiên khác. Vui lòng tải lại.");
        }
        String name = notBlank(req.name()) ? limit(req.name().trim(), 200) : cur.name();
        String group = notBlank(req.feeGroup()) ? req.feeGroup().trim().toUpperCase(Locale.ROOT) : cur.feeGroup();
        if (!VALID_GROUPS.contains(group)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_FEE_DATA", "Nhóm khoản thu không hợp lệ.");
        }
        long amount = req.amountVnd() != null ? req.amountVnd() : cur.amountVnd();
        if (amount < 0) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_FEE_DATA", "Số tiền không được âm.");
        }
        LocalDate dueDate = req.dueDate() != null ? req.dueDate() : cur.dueDate();
        boolean mandatory = req.isMandatory() != null ? req.isMandatory() : cur.isMandatory();
        String desc = req.description() != null ? trimToNull(req.description(), 500) : cur.description();
        String status = notBlank(req.status()) ? req.status().trim().toUpperCase(Locale.ROOT) : cur.status();
        if (!Set.of("ACTIVE", "ARCHIVED").contains(status)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_FEE_DATA", "Trạng thái khoản thu không hợp lệ.");
        }

        jdbc.update("""
                UPDATE fee_categories
                SET name = ?, fee_group = ?, amount_vnd = ?, due_date = ?, is_mandatory = ?,
                    description = ?, status = ?, version = version + 1
                WHERE id = ?
                """, name, group, amount, dueDate, mandatory, desc, status, id);

        audit.record(p.getId().toString(), "USER", "FEE_CATEGORY_UPDATED", "FEE_CATEGORY",
                String.valueOf(id), null, null, null, "SUCCESS");
        return getCategoryById(id);
    }

    public List<FeeExemptionDto> listExemptions(Long academicYearId, Long classId, UserPrincipal p) {
        requireFeeManager(p);
        Long yearId = academicYearId != null ? academicYearId : findCurrentAcademicYearId();
        MapSqlParameterSource params = new MapSqlParameterSource("yearId", yearId);
        StringBuilder where = new StringBuilder(" WHERE ex.academic_year_id = :yearId ");
        if (classId != null) {
            where.append(" AND e.class_id = :classId ");
            params.addValue("classId", classId);
        }
        return namedJdbc.query("""
                SELECT ex.id, ex.student_id, st.student_code, u.full_name AS student_name,
                       c.id AS class_id, c.name AS class_name, ex.academic_year_id,
                       ex.exemption_type, ex.discount_percent, ex.reason, ex.decision_no, ex.created_at
                FROM student_fee_exemptions ex
                JOIN students st ON st.id = ex.student_id
                JOIN users u ON u.id = st.id
                LEFT JOIN enrollments e ON e.student_id = ex.student_id AND e.academic_year_id = ex.academic_year_id AND e.status = 'STUDYING'
                LEFT JOIN classes c ON c.id = e.class_id
                """ + where + " ORDER BY c.name NULLS LAST, st.student_code ASC",
                params, (rs, i) -> mapExemption(rs));
    }

    @Transactional
    public FeeExemptionDto upsertExemption(UpsertFeeExemptionRequest req, UserPrincipal p) {
        requireFeeManager(p);
        if (req == null || req.studentId() == null || !notBlank(req.exemptionType()) || !notBlank(req.reason())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_FEE_DATA",
                    "Vui lòng nhập học sinh, diện miễn giảm và lý do xét miễn giảm.");
        }
        String type = req.exemptionType().trim().toUpperCase(Locale.ROOT);
        if (!VALID_EXEMPTIONS.contains(type)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_FEE_DATA", "Diện miễn giảm không hợp lệ: " + type);
        }
        int discountPercent = switch (type) {
            case "EXEMPT_100" -> 100;
            case "REDUCE_70" -> 70;
            case "REDUCE_50" -> 50;
            default -> 0;
        };
        Long yearId = req.academicYearId() != null ? req.academicYearId() : findCurrentAcademicYearId();

        Long id = jdbc.queryForObject("""
                INSERT INTO student_fee_exemptions (
                    student_id, academic_year_id, exemption_type, discount_percent, reason, decision_no, approved_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (student_id, academic_year_id) DO UPDATE SET
                    exemption_type = EXCLUDED.exemption_type,
                    discount_percent = EXCLUDED.discount_percent,
                    reason = EXCLUDED.reason,
                    decision_no = EXCLUDED.decision_no,
                    approved_by = EXCLUDED.approved_by
                RETURNING id
                """, Long.class,
                req.studentId(), yearId, type, discountPercent,
                limit(req.reason().trim(), 500), trimToNull(req.decisionNo(), 80), p.getId());

        audit.record(p.getId().toString(), "USER", "FEE_EXEMPTION_SAVED", "STUDENT_FEE_EXEMPTION",
                String.valueOf(id), null, null, null, "SUCCESS");
        return jdbc.queryForObject("""
                SELECT ex.id, ex.student_id, st.student_code, u.full_name AS student_name,
                       c.id AS class_id, c.name AS class_name, ex.academic_year_id,
                       ex.exemption_type, ex.discount_percent, ex.reason, ex.decision_no, ex.created_at
                FROM student_fee_exemptions ex
                JOIN students st ON st.id = ex.student_id
                JOIN users u ON u.id = st.id
                LEFT JOIN enrollments e ON e.student_id = ex.student_id AND e.academic_year_id = ex.academic_year_id AND e.status = 'STUDYING'
                LEFT JOIN classes c ON c.id = e.class_id
                WHERE ex.id = ?
                """, (rs, i) -> mapExemption(rs), id);
    }

    @Transactional
    public GenerateInvoicesResultDto generateInvoices(GenerateInvoicesRequest req, UserPrincipal p) {
        requireFeeManager(p);
        Long yearId = (req != null && req.academicYearId() != null) ? req.academicYearId() : findCurrentAcademicYearId();
        boolean includeVoluntary = req == null || req.includeVoluntary() == null || req.includeVoluntary();

        List<FeeCategoryDto> categories = listCategories(yearId, p).stream()
                .filter(c -> "ACTIVE".equals(c.status()))
                .filter(c -> c.isMandatory() || includeVoluntary)
                .toList();
        if (categories.isEmpty()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "NO_ACTIVE_FEE_CATEGORIES",
                    "Năm học chưa có khoản thu đang hoạt động để lập phiếu thu.");
        }

        Map<Long, Integer> exemptions = new HashMap<>();
        jdbc.query(
                "SELECT student_id, discount_percent FROM student_fee_exemptions WHERE academic_year_id = ?",
                rs -> {
                    exemptions.put(rs.getLong("student_id"), rs.getInt("discount_percent"));
                },
                yearId);

        MapSqlParameterSource enrParams = new MapSqlParameterSource("yearId", yearId);
        String classWhere = "";
        if (req != null && req.classId() != null) {
            classWhere = " AND e.class_id = :classId ";
            enrParams.addValue("classId", req.classId());
        }
        List<Map<String, Object>> enrollments = namedJdbc.queryForList("""
                SELECT e.student_id, e.class_id, st.student_code, extract(year FROM ay.start_date)::int AS start_year
                FROM enrollments e
                JOIN students st ON st.id = e.student_id
                JOIN academic_years ay ON ay.id = e.academic_year_id
                WHERE e.academic_year_id = :yearId AND e.status = 'STUDYING'
                """ + classWhere + " ORDER BY e.class_id, st.student_code", enrParams);

        LocalDate maxDue = categories.stream().map(FeeCategoryDto::dueDate).max(Comparator.naturalOrder()).orElse(LocalDate.now(VN_ZONE));
        LocalDate today = LocalDate.now(VN_ZONE);
        int created = 0;
        int updated = 0;
        int skipped = 0;

        for (Map<String, Object> enr : enrollments) {
            Long stuId = ((Number) enr.get("student_id")).longValue();
            Long clsId = ((Number) enr.get("class_id")).longValue();
            String stuCode = String.valueOf(enr.get("student_code"));
            int startYear = ((Number) enr.get("start_year")).intValue();
            int discountPct = exemptions.getOrDefault(stuId, 0);

            long totalOrig = 0L;
            long totalDisc = 0L;
            long totalPay = 0L;
            List<long[]> itemCalcs = new ArrayList<>();
            for (FeeCategoryDto cat : categories) {
                long orig = cat.amountVnd();
                long disc = ("INSURANCE".equals(cat.feeGroup()) || "SHARED_SERVICE".equals(cat.feeGroup())) && discountPct > 0
                        ? Math.round(orig * discountPct / 100.0)
                        : 0L;
                long pay = Math.max(0L, orig - disc);
                totalOrig += orig;
                totalDisc += disc;
                totalPay += pay;
                itemCalcs.add(new long[]{cat.id(), orig, disc, pay});
            }

            List<Map<String, Object>> existing = jdbc.queryForList(
                    "SELECT id, paid_amount_vnd FROM fee_invoices WHERE student_id = ? AND academic_year_id = ?",
                    stuId, yearId);
            String initStatus = totalPay == 0 ? "EXEMPT" : (maxDue.isBefore(today) ? "OVERDUE" : "UNPAID");
            String initMethod = totalPay == 0 ? "EXEMPT" : null;

            Long invoiceId;
            if (existing.isEmpty()) {
                String invNo = limit("PT-" + startYear + "-" + stuCode + "-" + stuId, 64);
                invoiceId = jdbc.queryForObject("""
                        INSERT INTO fee_invoices (
                            invoice_no, student_id, class_id, academic_year_id,
                            total_amount_vnd, discount_amount_vnd, payable_amount_vnd, paid_amount_vnd,
                            due_date, status, payment_method, recorded_by
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
                        RETURNING id
                        """, Long.class,
                        invNo, stuId, clsId, yearId,
                        totalOrig, totalDisc, totalPay, maxDue, initStatus, initMethod, p.getId());
                created++;
            } else {
                long paid = ((Number) existing.getFirst().get("paid_amount_vnd")).longValue();
                invoiceId = ((Number) existing.getFirst().get("id")).longValue();
                if (paid > 0) {
                    skipped++;
                    continue;
                }
                jdbc.update("""
                        UPDATE fee_invoices
                        SET class_id = ?, total_amount_vnd = ?, discount_amount_vnd = ?, payable_amount_vnd = ?,
                            due_date = ?, status = ?, payment_method = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
                        WHERE id = ?
                        """, clsId, totalOrig, totalDisc, totalPay, maxDue, initStatus, initMethod, invoiceId);
                jdbc.update("DELETE FROM fee_invoice_items WHERE invoice_id = ?", invoiceId);
                updated++;
            }

            for (int idx = 0; idx < categories.size(); idx++) {
                FeeCategoryDto cat = categories.get(idx);
                long[] calc = itemCalcs.get(idx);
                jdbc.update("""
                        INSERT INTO fee_invoice_items (
                            invoice_id, category_id, category_name, fee_group,
                            original_amount_vnd, discount_amount_vnd, payable_amount_vnd
                        ) VALUES (?, ?, ?, ?, ?, ?, ?)
                        """, invoiceId, cat.id(), cat.name(), cat.feeGroup(), calc[1], calc[2], calc[3]);
            }
        }

        long totalInvoices = countLong("SELECT count(*) FROM fee_invoices WHERE academic_year_id = ?", yearId);
        audit.record(p.getId().toString(), "USER", "FEE_INVOICES_GENERATED", "FEE_INVOICE",
                String.valueOf(yearId), null, null, null, "SUCCESS");
        return new GenerateInvoicesResultDto(yearId, created, updated, skipped, totalInvoices, ILLUSTRATIVE_NOTE);
    }

    public InvoicePage listInvoices(
            Long academicYearId, Long classId, String status, String search, int page, int size, UserPrincipal p) {
        if (page < 1 || size < 1 || size > 100) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAGINATION", "Tham số phân trang không hợp lệ.");
        }
        boolean manager = isFeeManager(p);
        List<Long> homeroomClasses = findHomeroomClassIds(p);
        if (!manager && homeroomClasses.isEmpty()) {
            throw new AppException(HttpStatus.FORBIDDEN, "FEE_FORBIDDEN",
                    "Chỉ kế toán, Ban Giám hiệu hoặc GVCN lớp mới được xem danh sách phiếu thu.");
        }
        if (!manager && classId != null && !homeroomClasses.contains(classId)) {
            throw new AppException(HttpStatus.FORBIDDEN, "FEE_FORBIDDEN",
                    "GVCN chỉ được xem phiếu thu của lớp mình chủ nhiệm.");
        }

        Long yearId = academicYearId != null ? academicYearId : findCurrentAcademicYearId();
        StringBuilder where = new StringBuilder(" WHERE fi.academic_year_id = :yearId ");
        MapSqlParameterSource params = new MapSqlParameterSource("yearId", yearId);
        if (classId != null) {
            where.append(" AND fi.class_id = :classId ");
            params.addValue("classId", classId);
        } else if (!manager) {
            where.append(" AND fi.class_id IN (:homeroomClasses) ");
            params.addValue("homeroomClasses", homeroomClasses);
        }
        if (notBlank(status)) {
            where.append(" AND fi.status = :status ");
            params.addValue("status", status.trim().toUpperCase(Locale.ROOT));
        }
        if (notBlank(search)) {
            where.append(" AND (lower(u.full_name) LIKE :q OR lower(st.student_code) LIKE :q OR lower(fi.invoice_no) LIKE :q) ");
            params.addValue("q", "%" + search.trim().toLowerCase(Locale.ROOT) + "%");
        }

        String fromSql = """
                FROM fee_invoices fi
                JOIN students st ON st.id = fi.student_id
                JOIN users u ON u.id = st.id
                JOIN classes c ON c.id = fi.class_id
                JOIN academic_years ay ON ay.id = fi.academic_year_id
                LEFT JOIN users rec ON rec.id = fi.recorded_by
                """;
        Long totalObj = namedJdbc.queryForObject("SELECT count(*) " + fromSql + where, params, Long.class);
        long total = totalObj == null ? 0L : totalObj;

        params.addValue("limit", size);
        params.addValue("offset", (long) (page - 1) * size);
        List<FeeInvoiceDto> items = namedJdbc.query("""
                SELECT fi.*, st.student_code, u.full_name AS student_name, c.name AS class_name,
                       ay.name AS year_name, rec.full_name AS recorded_by_name
                """ + fromSql + where + " ORDER BY c.name ASC, st.student_code ASC LIMIT :limit OFFSET :offset",
                params, (rs, i) -> mapInvoice(rs, List.of()));

        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new InvoicePage(items, new PageMeta(page, size, total, totalPages));
    }

    public FeeInvoiceDto getInvoiceDetail(Long invoiceId, UserPrincipal p) {
        FeeInvoiceDto inv = loadInvoiceWithItems(invoiceId);
        if (!canReadInvoice(inv, p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "FEE_FORBIDDEN",
                    "Bạn không có quyền xem chi tiết phiếu thu này.");
        }
        return inv;
    }

    @Transactional
    public FeeInvoiceDto recordPayment(Long invoiceId, RecordPaymentRequest req, UserPrincipal p) {
        requireFeeManager(p);
        FeeInvoiceDto cur = loadInvoiceWithItems(invoiceId);
        if (req == null || req.amountVnd() == null || req.amountVnd() <= 0 || !notBlank(req.paymentMethod())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAYMENT_DATA",
                    "Vui lòng nhập số tiền thu (> 0) và hình thức ghi nhận thu hợp lệ.");
        }
        String method = req.paymentMethod().trim().toUpperCase(Locale.ROOT);
        if (!VALID_PAY_METHODS.contains(method)) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_PAYMENT_METHOD",
                    "Hình thức ghi nhận thu chỉ hỗ trợ CASH (tiền mặt) hoặc BANK_TRANSFER_RECORDED (chuyển khoản đã xác nhận).");
        }
        if (req.version() != null && !req.version().equals(cur.version())) {
            throw new AppException(HttpStatus.CONFLICT, "VERSION_CONFLICT",
                    "Phiếu thu đã được cập nhật bởi phiên khác. Vui lòng tải lại.");
        }
        long newPaid = cur.paidAmountVnd() + req.amountVnd();
        if (newPaid > cur.payableAmountVnd()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "FEE_OVERPAYMENT",
                    "Số tiền ghi nhận vượt quá số tiền còn phải nộp (" + formatVnd(cur.remainingAmountVnd()) + ").");
        }
        String newStatus = newPaid == cur.payableAmountVnd()
                ? (cur.payableAmountVnd() == 0 ? "EXEMPT" : "PAID")
                : "PARTIAL";

        jdbc.update("""
                UPDATE fee_invoices
                SET paid_amount_vnd = ?, status = ?, payment_method = ?,
                    payment_note = COALESCE(?, payment_note),
                    paid_at = CURRENT_TIMESTAMP,
                    recorded_by = ?,
                    version = version + 1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """, newPaid, newStatus, method, trimToNull(req.paymentNote(), 500), p.getId(), invoiceId);

        audit.record(p.getId().toString(), "USER", "FEE_PAYMENT_RECORDED", "FEE_INVOICE",
                String.valueOf(invoiceId), null, null, null, "SUCCESS");
        return loadInvoiceWithItems(invoiceId);
    }

    public String renderReceiptHtml(Long invoiceId, UserPrincipal p) {
        FeeInvoiceDto inv = loadInvoiceWithItems(invoiceId);
        if (!canReadInvoice(inv, p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "FEE_FORBIDDEN",
                    "Bạn không có quyền in biên lai của phiếu thu này.");
        }
        StringBuilder rowsHtml = new StringBuilder();
        int idx = 1;
        for (FeeInvoiceItemDto item : inv.items()) {
            rowsHtml.append("<tr>")
                    .append("<td style='text-align:center'>").append(idx++).append("</td>")
                    .append("<td>").append(escapeHtml(item.categoryName())).append("</td>")
                    .append("<td>").append(escapeHtml(item.feeGroupLabel())).append("</td>")
                    .append("<td style='text-align:right'>").append(formatVnd(item.originalAmountVnd())).append("</td>")
                    .append("<td style='text-align:right'>").append(formatVnd(item.discountAmountVnd())).append("</td>")
                    .append("<td style='text-align:right;font-weight:600'>").append(formatVnd(item.payableAmountVnd())).append("</td>")
                    .append("</tr>");
        }
        String paidDate = inv.paidAt() == null
                ? "Chưa hoàn tất"
                : inv.paidAt().atZone(VN_ZONE).toLocalDate().format(VN_DATE);
        return """
                <!DOCTYPE html>
                <html lang="vi">
                <head>
                  <meta charset="UTF-8"/>
                  <title>Biên lai khoản thu minh họa — %s</title>
                  <style>
                    body { font-family: 'Times New Roman', Georgia, serif; color: #111827; margin: 24px auto; max-width: 780px; line-height: 1.5; }
                    .banner { background: #fef3c7; border: 1px solid #f59e0b; padding: 10px 14px; border-radius: 6px; margin-bottom: 16px; font-weight: bold; color: #92400e; text-align: center; }
                    .header { display: flex; justify-content: space-between; margin-bottom: 16px; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; }
                    h1 { text-align: center; font-size: 20px; margin: 12px 0 4px; color: #1e3a8a; }
                    .sub { text-align: center; font-style: italic; margin-bottom: 16px; }
                    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; margin-bottom: 14px; }
                    table { width: 100%%; border-collapse: collapse; margin: 12px 0; }
                    th, td { border: 1px solid #cbd5e1; padding: 7px 10px; font-size: 14px; }
                    th { background: #eff6ff; text-align: left; }
                    .totals { margin-top: 12px; width: 340px; margin-left: auto; }
                    .totals div { display: flex; justify-content: space-between; padding: 3px 0; }
                    .signs { display: flex; justify-content: space-around; margin-top: 36px; text-align: center; }
                    @media print { .no-print { display: none; } body { margin: 8mm; } }
                  </style>
                </head>
                <body>
                  <div class="banner">Số tiền minh họa — phiếu ghi nhận thu nội bộ (không phải hóa đơn điện tử / không thanh toán trực tuyến)</div>
                  <div class="header">
                    <div><strong>SỞ GD&amp;ĐT TP. HỒ CHÍ MINH</strong><br/><strong>TRƯỜNG THPT PHAN VĂN HỚN</strong></div>
                    <div style="text-align:right">Số phiếu: <strong>%s</strong><br/>Năm học: %s</div>
                  </div>
                  <h1>BIÊN LAI GHI NHẬN KHOẢN THU (MINH HỌA)</h1>
                  <div class="sub">Trạng thái: %s &bull; Hình thức: %s</div>
                  <div class="meta">
                    <div>Học sinh: <strong>%s</strong></div>
                    <div>Mã học sinh: <strong>%s</strong></div>
                    <div>Lớp: <strong>%s</strong></div>
                    <div>Hạn nộp: <strong>%s</strong></div>
                    <div>Ngày ghi nhận gần nhất: <strong>%s</strong></div>
                    <div>Ghi chú: %s</div>
                  </div>
                  <table>
                    <thead>
                      <tr><th style="width:42px;text-align:center">STT</th><th>Khoản thu (minh họa)</th><th>Nhóm</th><th style="text-align:right">Định mức</th><th style="text-align:right">Miễn/Giảm</th><th style="text-align:right">Phải nộp</th></tr>
                    </thead>
                    <tbody>%s</tbody>
                  </table>
                  <div class="totals">
                    <div><span>Tổng định mức minh họa:</span><strong>%s</strong></div>
                    <div><span>Tổng miễn/giảm:</span><strong>%s</strong></div>
                    <div><span>Tổng phải nộp:</span><strong>%s</strong></div>
                    <div><span>Đã ghi nhận thu:</span><strong style="color:#15803d">%s</strong></div>
                    <div><span>Còn lại:</span><strong style="color:#b91c1c">%s</strong></div>
                  </div>
                  <div class="signs">
                    <div><strong>Người nộp tiền</strong><br/><em>(Ký, ghi rõ họ tên)</em></div>
                    <div><strong>Kế toán / Thủ quỹ ghi nhận</strong><br/><em>%s</em></div>
                  </div>
                </body>
                </html>
                """.formatted(
                escapeHtml(inv.invoiceNo()),
                escapeHtml(inv.invoiceNo()),
                escapeHtml(inv.academicYearName()),
                escapeHtml(inv.statusLabel()),
                escapeHtml(inv.paymentMethodLabel()),
                escapeHtml(inv.studentName()),
                escapeHtml(inv.studentCode()),
                escapeHtml(inv.className()),
                inv.dueDate() == null ? "—" : inv.dueDate().format(VN_DATE),
                paidDate,
                escapeHtml(inv.paymentNote() == null ? "—" : inv.paymentNote()),
                rowsHtml,
                formatVnd(inv.totalAmountVnd()),
                formatVnd(inv.discountAmountVnd()),
                formatVnd(inv.payableAmountVnd()),
                formatVnd(inv.paidAmountVnd()),
                formatVnd(inv.remainingAmountVnd()),
                escapeHtml(inv.recordedByName() == null ? "Bộ phận Tài vụ" : inv.recordedByName())
        );
    }

    public ClassDebtSummaryDto getClassDebt(Long classId, Long academicYearId, UserPrincipal p) {
        if (!isFeeManager(p) && !access.homeroom(p, classId)) {
            throw new AppException(HttpStatus.FORBIDDEN, "FEE_FORBIDDEN",
                    "Chỉ kế toán, BGH hoặc GVCN đúng lớp mới được xem công nợ lớp này.");
        }
        Long yearId = academicYearId != null ? academicYearId : findCurrentAcademicYearId();
        List<Map<String, Object>> cls = jdbc.queryForList("SELECT id, name FROM classes WHERE id = ?", classId);
        if (cls.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "CLASS_NOT_FOUND", "Không tìm thấy lớp học.");
        }
        String className = String.valueOf(cls.getFirst().get("name"));

        List<FeeInvoiceDto> invoices = jdbc.query("""
                SELECT fi.*, st.student_code, u.full_name AS student_name, c.name AS class_name,
                       ay.name AS year_name, rec.full_name AS recorded_by_name
                FROM fee_invoices fi
                JOIN students st ON st.id = fi.student_id
                JOIN users u ON u.id = st.id
                JOIN classes c ON c.id = fi.class_id
                JOIN academic_years ay ON ay.id = fi.academic_year_id
                LEFT JOIN users rec ON rec.id = fi.recorded_by
                WHERE fi.class_id = ? AND fi.academic_year_id = ?
                ORDER BY st.student_code ASC
                """, (rs, i) -> mapInvoice(rs, List.of()), classId, yearId);

        long paidStudents = invoices.stream().filter(i -> "PAID".equals(i.status())).count();
        long partialStudents = invoices.stream().filter(i -> "PARTIAL".equals(i.status())).count();
        long unpaidOrOverdue = invoices.stream().filter(i -> "UNPAID".equals(i.status()) || "OVERDUE".equals(i.status())).count();
        long exemptStudents = invoices.stream().filter(i -> "EXEMPT".equals(i.status())).count();
        long totalPayable = invoices.stream().mapToLong(FeeInvoiceDto::payableAmountVnd).sum();
        long totalPaid = invoices.stream().mapToLong(FeeInvoiceDto::paidAmountVnd).sum();
        long totalRemaining = invoices.stream().mapToLong(FeeInvoiceDto::remainingAmountVnd).sum();
        List<FeeInvoiceDto> debtors = invoices.stream().filter(i -> i.remainingAmountVnd() > 0).toList();

        return new ClassDebtSummaryDto(
                classId, className, yearId, invoices.size(),
                paidStudents, partialStudents, unpaidOrOverdue, exemptStudents,
                totalPayable, totalPaid, totalRemaining, ILLUSTRATIVE_NOTE, debtors);
    }

    public FeeStatsDto getStats(Long academicYearId, UserPrincipal p) {
        requireFeeManager(p);
        Long yearId = academicYearId != null ? academicYearId : findCurrentAcademicYearId();
        String yearName = yearId == null ? "" : jdbc.queryForObject(
                "SELECT name FROM academic_years WHERE id = ?", String.class, yearId);

        Map<String, Object> agg = jdbc.queryForMap("""
                SELECT count(*) AS total_inv,
                       count(*) FILTER (WHERE status = 'PAID') AS paid_cnt,
                       count(*) FILTER (WHERE status = 'PARTIAL') AS partial_cnt,
                       count(*) FILTER (WHERE status = 'UNPAID') AS unpaid_cnt,
                       count(*) FILTER (WHERE status = 'OVERDUE') AS overdue_cnt,
                       count(*) FILTER (WHERE status = 'EXEMPT') AS exempt_cnt,
                       COALESCE(sum(total_amount_vnd), 0) AS total_orig,
                       COALESCE(sum(discount_amount_vnd), 0) AS total_disc,
                       COALESCE(sum(payable_amount_vnd), 0) AS total_pay,
                       COALESCE(sum(paid_amount_vnd), 0) AS total_paid
                FROM fee_invoices
                WHERE academic_year_id = ?
                """, yearId);

        long exemptionCount = countLong(
                "SELECT count(*) FROM student_fee_exemptions WHERE academic_year_id = ? AND exemption_type <> 'NONE'",
                yearId);
        long totalPayable = ((Number) agg.get("total_pay")).longValue();
        long totalPaid = ((Number) agg.get("total_paid")).longValue();
        long totalRemaining = Math.max(0L, totalPayable - totalPaid);
        double rate = totalPayable <= 0 ? 100.0 : Math.round(totalPaid * 1000.0 / totalPayable) / 10.0;

        List<ClassFeeStatRowDto> byClass = jdbc.query("""
                SELECT c.id AS class_id, c.name AS class_name, c.grade_level,
                       count(fi.id) AS inv_cnt,
                       count(*) FILTER (WHERE fi.status = 'PAID') AS paid_cnt,
                       count(*) FILTER (WHERE fi.status = 'EXEMPT') AS exempt_cnt,
                       count(*) FILTER (WHERE fi.payable_amount_vnd > fi.paid_amount_vnd) AS debt_cnt,
                       COALESCE(sum(fi.payable_amount_vnd), 0) AS pay_vnd,
                       COALESCE(sum(fi.paid_amount_vnd), 0) AS paid_vnd
                FROM fee_invoices fi
                JOIN classes c ON c.id = fi.class_id
                WHERE fi.academic_year_id = ?
                GROUP BY c.id, c.name, c.grade_level
                ORDER BY c.grade_level ASC, c.name ASC
                """, (rs, i) -> {
            long pay = rs.getLong("pay_vnd");
            long paid = rs.getLong("paid_vnd");
            return new ClassFeeStatRowDto(
                    rs.getLong("class_id"),
                    rs.getString("class_name"),
                    rs.getInt("grade_level"),
                    rs.getLong("inv_cnt"),
                    rs.getLong("paid_cnt"),
                    rs.getLong("exempt_cnt"),
                    rs.getLong("debt_cnt"),
                    pay, paid, Math.max(0L, pay - paid));
        }, yearId);

        return new FeeStatsDto(
                yearId, yearName,
                ((Number) agg.get("total_inv")).longValue(),
                ((Number) agg.get("paid_cnt")).longValue(),
                ((Number) agg.get("partial_cnt")).longValue(),
                ((Number) agg.get("unpaid_cnt")).longValue(),
                ((Number) agg.get("overdue_cnt")).longValue(),
                ((Number) agg.get("exempt_cnt")).longValue(),
                exemptionCount,
                ((Number) agg.get("total_orig")).longValue(),
                ((Number) agg.get("total_disc")).longValue(),
                totalPayable, totalPaid, totalRemaining, rate,
                ILLUSTRATIVE_NOTE, byClass);
    }

    public ResponseEntity<byte[]> exportExcel(Long academicYearId, Long classId, UserPrincipal p) {
        requireFeeManager(p);
        Long yearId = academicYearId != null ? academicYearId : findCurrentAcademicYearId();
        FeeStatsDto stats = getStats(yearId, p);

        MapSqlParameterSource params = new MapSqlParameterSource("yearId", yearId);
        String classWhere = "";
        if (classId != null) {
            classWhere = " AND fi.class_id = :classId ";
            params.addValue("classId", classId);
        }
        List<FeeInvoiceDto> invoices = namedJdbc.query("""
                SELECT fi.*, st.student_code, u.full_name AS student_name, c.name AS class_name,
                       ay.name AS year_name, rec.full_name AS recorded_by_name
                FROM fee_invoices fi
                JOIN students st ON st.id = fi.student_id
                JOIN users u ON u.id = st.id
                JOIN classes c ON c.id = fi.class_id
                JOIN academic_years ay ON ay.id = fi.academic_year_id
                LEFT JOIN users rec ON rec.id = fi.recorded_by
                WHERE fi.academic_year_id = :yearId
                """ + classWhere + " ORDER BY c.name ASC, st.student_code ASC",
                params, (rs, i) -> mapInvoice(rs, List.of()));

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            ExcelStyleKit.Styles st = ExcelStyleKit.createStyles(wb);

            Sheet s1 = wb.createSheet(ExcelStyleKit.safeSheetName(wb, "Tong hop theo lop"));
            ExcelStyleKit.setText(s1.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN — SỔ THEO DÕI KHOẢN THU (MINH HỌA)", st.titleHeader());
            ExcelStyleKit.setText(s1.createRow(1), 0, "Năm học: " + stats.academicYearName(), st.metaText());
            ExcelStyleKit.setText(s1.createRow(2), 0, ILLUSTRATIVE_NOTE, st.noteItalic());
            Row h1 = s1.createRow(4);
            String[] cols1 = {"STT", "Lớp", "Khối", "Tổng HS", "Đã nộp đủ", "Miễn 100%", "Còn nợ", "Phải thu (đ)", "Đã thu (đ)", "Còn nợ (đ)"};
            for (int c = 0; c < cols1.length; c++) ExcelStyleKit.setText(h1, c, cols1[c], st.tableHeader());
            int rIdx = 5;
            int stt = 1;
            for (ClassFeeStatRowDto rowData : stats.byClass()) {
                if (classId != null && !classId.equals(rowData.classId())) continue;
                Row r = s1.createRow(rIdx++);
                ExcelStyleKit.setInt(r, 0, stt++, st.integerCell());
                ExcelStyleKit.setText(r, 1, rowData.className(), st.centerText());
                ExcelStyleKit.setInt(r, 2, rowData.gradeLevel(), st.integerCell());
                ExcelStyleKit.setInt(r, 3, (int) rowData.invoiceCount(), st.integerCell());
                ExcelStyleKit.setInt(r, 4, (int) rowData.paidCount(), st.integerCell());
                ExcelStyleKit.setInt(r, 5, (int) rowData.exemptCount(), st.integerCell());
                ExcelStyleKit.setInt(r, 6, (int) rowData.debtCount(), st.integerCell());
                r.createCell(7).setCellValue((double) rowData.payableVnd());
                r.getCell(7).setCellStyle(st.integerCell());
                r.createCell(8).setCellValue((double) rowData.paidVnd());
                r.getCell(8).setCellStyle(st.integerCell());
                r.createCell(9).setCellValue((double) rowData.remainingVnd());
                r.getCell(9).setCellStyle(st.integerCell());
            }
            for (int c = 0; c < cols1.length; c++) s1.setColumnWidth(c, c == 0 ? 1800 : 4400);

            Sheet s2 = wb.createSheet(ExcelStyleKit.safeSheetName(wb, "Chi tiet phieu thu"));
            ExcelStyleKit.setText(s2.createRow(0), 0, "CHI TIẾT PHIẾU THU HỌC SINH (MINH HỌA)", st.titleHeader());
            ExcelStyleKit.setText(s2.createRow(1), 0, ILLUSTRATIVE_NOTE, st.noteItalic());
            Row h2 = s2.createRow(3);
            String[] cols2 = {"STT", "Số phiếu", "Mã HS", "Họ và tên", "Lớp", "Định mức (đ)", "Miễn giảm (đ)", "Phải nộp (đ)", "Đã nộp (đ)", "Còn nợ (đ)", "Trạng thái", "Hình thức"};
            for (int c = 0; c < cols2.length; c++) ExcelStyleKit.setText(h2, c, cols2[c], st.tableHeader());
            int r2 = 4;
            int stt2 = 1;
            for (FeeInvoiceDto inv : invoices) {
                Row r = s2.createRow(r2++);
                ExcelStyleKit.setInt(r, 0, stt2++, st.integerCell());
                ExcelStyleKit.setText(r, 1, inv.invoiceNo(), st.centerText());
                ExcelStyleKit.setText(r, 2, inv.studentCode(), st.centerText());
                ExcelStyleKit.setText(r, 3, inv.studentName(), st.leftText());
                ExcelStyleKit.setText(r, 4, inv.className(), st.centerText());
                r.createCell(5).setCellValue((double) inv.totalAmountVnd());
                r.getCell(5).setCellStyle(st.integerCell());
                r.createCell(6).setCellValue((double) inv.discountAmountVnd());
                r.getCell(6).setCellStyle(st.integerCell());
                r.createCell(7).setCellValue((double) inv.payableAmountVnd());
                r.getCell(7).setCellStyle(st.integerCell());
                r.createCell(8).setCellValue((double) inv.paidAmountVnd());
                r.getCell(8).setCellStyle(st.integerCell());
                r.createCell(9).setCellValue((double) inv.remainingAmountVnd());
                r.getCell(9).setCellStyle(st.integerCell());
                ExcelStyleKit.setText(r, 10, inv.statusLabel(), st.centerText());
                ExcelStyleKit.setText(r, 11, inv.paymentMethodLabel(), st.centerText());
            }
            for (int c = 0; c < cols2.length; c++) s2.setColumnWidth(c, c == 3 ? 6500 : 4200);

            return ExcelStyleKit.toXlsxResponse(wb, "so-khoan-thu-minh-hoa");
        } catch (Exception ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED",
                    "Không thể xuất sổ khoản thu ra Excel.");
        }
    }

    public MyFeesResponse getMyFees(Long academicYearId, Long requestedStudentId, UserPrincipal p) {
        Set<Long> personal = access.personalStudents(p);
        if (personal.isEmpty()) {
            throw new AppException(HttpStatus.FORBIDDEN, "FEE_FORBIDDEN",
                    "Chỉ học sinh hoặc phụ huynh đã xác minh mới xem được mục khoản thu cá nhân.");
        }
        Long studentId = requestedStudentId != null ? requestedStudentId : personal.stream().min(Long::compareTo).orElseThrow();
        if (!personal.contains(studentId)) {
            throw new AppException(HttpStatus.FORBIDDEN, "FEE_FORBIDDEN",
                    "Bạn không có quyền xem phiếu thu của học sinh này.");
        }
        Map<String, Object> stu = jdbc.queryForMap(
                "SELECT st.student_code, u.full_name FROM students st JOIN users u ON u.id = st.id WHERE st.id = ?",
                studentId);

        List<Long> ids = academicYearId == null
                ? jdbc.queryForList("""
                        SELECT id FROM fee_invoices
                        WHERE student_id = ?
                        ORDER BY academic_year_id DESC, id DESC
                        """, Long.class, studentId)
                : jdbc.queryForList("""
                        SELECT id FROM fee_invoices
                        WHERE student_id = ? AND academic_year_id = ?
                        ORDER BY academic_year_id DESC, id DESC
                        """, Long.class, studentId, academicYearId);
        List<FeeInvoiceDto> invoices = ids.stream().map(this::loadInvoiceWithItems).toList();
        return new MyFeesResponse(
                studentId, String.valueOf(stu.get("student_code")), String.valueOf(stu.get("full_name")),
                ILLUSTRATIVE_NOTE, invoices);
    }

    @Transactional
    public DispatchResultDto remindInvoice(Long invoiceId, UserPrincipal p) {
        requireFeeManager(p);
        FeeInvoiceDto inv = loadInvoiceWithItems(invoiceId);
        if (inv.remainingAmountVnd() <= 0) {
            throw new AppException(HttpStatus.BAD_REQUEST, "FEE_ALREADY_SETTLED",
                    "Phiếu thu này đã hoàn tất hoặc được miễn 100%, không cần gửi thông báo nhắc.");
        }
        String todayKey = LocalDate.now(VN_ZONE).toString();
        String title = "Nhắc khoản thu học phí (minh họa) — " + inv.studentName();
        String body = "Phiếu thu minh họa " + inv.invoiceNo() + " của học sinh " + inv.studentName()
                + " (" + inv.className() + ") còn " + formatVnd(inv.remainingAmountVnd())
                + ", hạn " + (inv.dueDate() == null ? "—" : inv.dueDate().format(VN_DATE))
                + ". " + ILLUSTRATIVE_NOTE;
        DispatchResultDto res = notifications.dispatchParentEvent(
                "FEE_DUE", "FEE_DUE:REMIND:" + invoiceId + ":" + todayKey,
                inv.studentId(), title, body, "/portal/khoan-thu");

        audit.record(p.getId().toString(), "USER", "FEE_REMINDER_SENT", "FEE_INVOICE",
                String.valueOf(invoiceId), null, null, null, "SUCCESS");
        return res;
    }

    private FeeCategoryDto getCategoryById(Long id) {
        List<FeeCategoryDto> rows = jdbc.query("""
                SELECT fc.id, fc.code, fc.academic_year_id, ay.name AS year_name, fc.name,
                       fc.fee_group, fc.amount_vnd, fc.due_date, fc.is_mandatory, fc.is_illustrative,
                       fc.description, fc.status, fc.version, fc.created_at
                FROM fee_categories fc
                JOIN academic_years ay ON ay.id = fc.academic_year_id
                WHERE fc.id = ?
                """, (rs, i) -> mapCategory(rs), id);
        if (rows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "FEE_CATEGORY_NOT_FOUND", "Không tìm thấy danh mục khoản thu.");
        }
        return rows.getFirst();
    }

    private FeeInvoiceDto loadInvoiceWithItems(Long invoiceId) {
        List<FeeInvoiceDto> invRows = jdbc.query("""
                SELECT fi.*, st.student_code, u.full_name AS student_name, c.name AS class_name,
                       ay.name AS year_name, rec.full_name AS recorded_by_name
                FROM fee_invoices fi
                JOIN students st ON st.id = fi.student_id
                JOIN users u ON u.id = st.id
                JOIN classes c ON c.id = fi.class_id
                JOIN academic_years ay ON ay.id = fi.academic_year_id
                LEFT JOIN users rec ON rec.id = fi.recorded_by
                WHERE fi.id = ?
                """, (rs, i) -> mapInvoice(rs, List.of()), invoiceId);
        if (invRows.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "FEE_INVOICE_NOT_FOUND", "Không tìm thấy phiếu thu.");
        }
        FeeInvoiceDto base = invRows.getFirst();
        List<FeeInvoiceItemDto> items = jdbc.query("""
                SELECT id, category_id, category_name, fee_group,
                       original_amount_vnd, discount_amount_vnd, payable_amount_vnd
                FROM fee_invoice_items
                WHERE invoice_id = ?
                ORDER BY id ASC
                """, (rs, i) -> {
            String grp = rs.getString("fee_group");
            return new FeeInvoiceItemDto(
                    rs.getLong("id"),
                    rs.getLong("category_id"),
                    rs.getString("category_name"),
                    grp,
                    feeGroupLabel(grp),
                    rs.getLong("original_amount_vnd"),
                    rs.getLong("discount_amount_vnd"),
                    rs.getLong("payable_amount_vnd"));
        }, invoiceId);

        return new FeeInvoiceDto(
                base.id(), base.invoiceNo(), base.studentId(), base.studentCode(), base.studentName(),
                base.classId(), base.className(), base.academicYearId(), base.academicYearName(),
                base.totalAmountVnd(), base.discountAmountVnd(), base.payableAmountVnd(),
                base.paidAmountVnd(), base.remainingAmountVnd(), base.dueDate(),
                base.status(), base.statusLabel(), base.paymentMethod(), base.paymentMethodLabel(),
                base.paymentNote(), base.paidAt(), base.recordedBy(), base.recordedByName(),
                base.version(), base.illustrativeNote(), items);
    }

    private void requireFeeManager(UserPrincipal p) {
        if (!isFeeManager(p)) {
            throw new AppException(HttpStatus.FORBIDDEN, "FEE_FORBIDDEN",
                    "Chỉ kế toán nhà trường hoặc Ban Giám hiệu mới có quyền quản trị khoản thu.");
        }
    }

    private boolean isFeeManager(UserPrincipal p) {
        return access.role(p, "ke_toan") || access.global(p, "principal");
    }

    private boolean canReadInvoice(FeeInvoiceDto inv, UserPrincipal p) {
        if (isFeeManager(p)) return true;
        if (access.personalStudents(p).contains(inv.studentId())) return true;
        return access.homeroom(p, inv.classId());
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

    private long countLong(String sql, Object... args) {
        Long v = jdbc.queryForObject(sql, Long.class, args);
        return v == null ? 0L : v;
    }

    private static FeeCategoryDto mapCategory(ResultSet rs) throws SQLException {
        String grp = rs.getString("fee_group");
        String st = rs.getString("status");
        return new FeeCategoryDto(
                rs.getLong("id"),
                rs.getString("code"),
                rs.getLong("academic_year_id"),
                rs.getString("year_name"),
                rs.getString("name"),
                grp,
                feeGroupLabel(grp),
                rs.getLong("amount_vnd"),
                toLocalDate(rs.getDate("due_date")),
                rs.getBoolean("is_mandatory"),
                rs.getBoolean("is_illustrative"),
                rs.getString("description"),
                st,
                "ACTIVE".equals(st) ? "Đang áp dụng" : "Đã lưu trữ",
                rs.getLong("version"),
                toInstant(rs.getTimestamp("created_at")),
                ILLUSTRATIVE_NOTE
        );
    }

    private static FeeExemptionDto mapExemption(ResultSet rs) throws SQLException {
        String type = rs.getString("exemption_type");
        return new FeeExemptionDto(
                rs.getLong("id"),
                rs.getLong("student_id"),
                rs.getString("student_code"),
                rs.getString("student_name"),
                rs.getObject("class_id") == null ? null : rs.getLong("class_id"),
                rs.getString("class_name"),
                rs.getLong("academic_year_id"),
                type,
                exemptionTypeLabel(type),
                rs.getInt("discount_percent"),
                rs.getString("reason"),
                rs.getString("decision_no"),
                toInstant(rs.getTimestamp("created_at"))
        );
    }

    private static FeeInvoiceDto mapInvoice(ResultSet rs, List<FeeInvoiceItemDto> items) throws SQLException {
        long payable = rs.getLong("payable_amount_vnd");
        long paid = rs.getLong("paid_amount_vnd");
        String st = rs.getString("status");
        String pm = rs.getString("payment_method");
        return new FeeInvoiceDto(
                rs.getLong("id"),
                rs.getString("invoice_no"),
                rs.getLong("student_id"),
                rs.getString("student_code"),
                rs.getString("student_name"),
                rs.getLong("class_id"),
                rs.getString("class_name"),
                rs.getLong("academic_year_id"),
                rs.getString("year_name"),
                rs.getLong("total_amount_vnd"),
                rs.getLong("discount_amount_vnd"),
                payable,
                paid,
                Math.max(0L, payable - paid),
                toLocalDate(rs.getDate("due_date")),
                st,
                invoiceStatusLabel(st),
                pm,
                paymentMethodLabel(pm),
                rs.getString("payment_note"),
                toInstant(rs.getTimestamp("paid_at")),
                rs.getObject("recorded_by") == null ? null : rs.getLong("recorded_by"),
                rs.getString("recorded_by_name"),
                rs.getLong("version"),
                ILLUSTRATIVE_NOTE,
                items
        );
    }

    public static String feeGroupLabel(String grp) {
        if (grp == null) return "";
        return switch (grp) {
            case "TUITION" -> "Học phí công lập (miễn theo NQ 217/2025/QH15)";
            case "INSURANCE" -> "BHYT học sinh (minh họa)";
            case "SHARED_SERVICE" -> "Dịch vụ dùng chung (minh họa — cần kế toán xác nhận)";
            case "VOLUNTARY" -> "Tự nguyện (minh họa — cần kế toán xác nhận)";
            default -> grp;
        };
    }

    public static String exemptionTypeLabel(String type) {
        if (type == null) return "";
        return switch (type) {
            case "EXEMPT_100" -> "Hỗ trợ/miễn 100% BHYT & khoản dịch vụ (minh họa)";
            case "REDUCE_70" -> "Hỗ trợ/giảm 70% BHYT & khoản dịch vụ (minh họa)";
            case "REDUCE_50" -> "Hỗ trợ/giảm 50% BHYT & khoản dịch vụ (minh họa)";
            case "NONE" -> "Không thuộc diện hỗ trợ/miễn giảm";
            default -> type;
        };
    }

    public static String invoiceStatusLabel(String st) {
        if (st == null) return "";
        return switch (st) {
            case "PAID" -> "Đã nộp đủ";
            case "PARTIAL" -> "Nộp một phần";
            case "UNPAID" -> "Chưa nộp";
            case "OVERDUE" -> "Quá hạn";
            case "EXEMPT" -> "Được miễn 100%";
            default -> st;
        };
    }

    public static String paymentMethodLabel(String pm) {
        if (pm == null) return "Chưa ghi nhận";
        return switch (pm) {
            case "CASH" -> "Tiền mặt (ghi nhận thủ công)";
            case "BANK_TRANSFER_RECORDED" -> "Chuyển khoản (đã xác nhận thủ công)";
            case "EXEMPT" -> "Miễn 100%";
            default -> pm;
        };
    }

    private static String formatVnd(long vnd) {
        return String.format(Locale.US, "%,d", vnd).replace(',', '.') + " đ";
    }

    private static String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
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
