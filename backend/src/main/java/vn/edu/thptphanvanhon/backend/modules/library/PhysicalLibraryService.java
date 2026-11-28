package vn.edu.thptphanvanhon.backend.modules.library;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.notification.service.MailQueue;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class PhysicalLibraryService {

    public static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<String> COPY_SOURCES = Set.of("MUA", "TANG", "KHAC");
    private static final Set<String> COPY_CONDITIONS = Set.of("NEW", "GOOD", "WORN", "DAMAGED");
    private static final Set<String> COPY_STATUSES = Set.of("AVAILABLE", "RESERVED", "BORROWED", "LOST", "RETIRED");
    private static final Set<String> CARD_TYPES = Set.of("STUDENT", "TEACHER", "STAFF");

    private final JdbcTemplate jdbc;
    private final EntityManager entityManager;
    private final DigitalLibraryService digitalLibrary;
    private final AcademicAccess academic;
    private final MailQueue mailQueue;
    private final AuditService audit;

    // --- 3.1 Book Titles & Copies ---

    @Transactional(readOnly = true)
    public ApiResponse<List<Map<String, Object>>> listTitles(
            UserPrincipal viewer, String q, String category, Integer grade, String subjectId,
            Boolean availableOnly, Boolean includeDeleted, int page, int size) {
        boolean canManage = digitalLibrary.isLibrarianOrPrincipal(viewer);
        boolean showDeleted = canManage && Boolean.TRUE.equals(includeDeleted);

        StringBuilder from = new StringBuilder(" FROM book_titles bt WHERE TRUE");
        List<Object> args = new ArrayList<>();
        if (!showDeleted) {
            from.append(" AND bt.deleted_at IS NULL");
        }
        if (category != null && !category.isBlank()) {
            from.append(" AND upper(bt.category) = ?");
            args.add(category.trim().toUpperCase(Locale.ROOT));
        }
        if (grade != null) {
            from.append(" AND bt.grade = ?");
            args.add(grade.shortValue());
        }
        if (subjectId != null && !subjectId.isBlank()) {
            from.append(" AND bt.subject_id = ?");
            args.add(subjectId.trim().toUpperCase(Locale.ROOT));
        }
        if (q != null && !q.isBlank()) {
            String term = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            from.append(" AND (lower(bt.title) LIKE ? OR lower(bt.authors) LIKE ? OR lower(coalesce(bt.isbn,'')) LIKE ? OR lower(coalesce(bt.external_id,'')) LIKE ?)");
            args.add(term);
            args.add(term);
            args.add(term);
            args.add(term);
        }
        if (Boolean.TRUE.equals(availableOnly)) {
            from.append(" AND EXISTS (SELECT 1 FROM book_copies bc WHERE bc.title_id = bt.id AND bc.status = 'AVAILABLE')");
        }

        Long total = jdbc.queryForObject("SELECT count(*)" + from, Long.class, args.toArray());
        long totalEl = total == null ? 0L : total;

        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((long) page * size);

        String selectSql = TITLE_WITH_COUNTS_SELECT + from + " ORDER BY bt.id ASC LIMIT ? OFFSET ?";
        List<Map<String, Object>> items = jdbc.query(selectSql, (rs, i) -> mapTitleRow(rs), pageArgs.toArray());
        return ApiResponse.ok(items, new PageMeta(page, size, totalEl, (int) ((totalEl + size - 1) / size)));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getTitleDetail(UserPrincipal viewer, long titleId) {
        boolean canManage = digitalLibrary.isLibrarianOrPrincipal(viewer);
        String sql = TITLE_WITH_COUNTS_SELECT + " FROM book_titles bt WHERE bt.id = ?" + (canManage ? "" : " AND bt.deleted_at IS NULL");
        List<Map<String, Object>> rows = jdbc.query(sql, (rs, i) -> mapTitleRow(rs), titleId);
        if (rows.isEmpty()) {
            throw notFound("BOOK_TITLE_NOT_FOUND", "Không tìm thấy đầu sách giấy.");
        }
        Map<String, Object> out = new LinkedHashMap<>(rows.getFirst());
        List<Map<String, Object>> copies = jdbc.query("""
                SELECT id, barcode, acquired_at, source, condition, status, retired_at, version
                FROM book_copies
                WHERE title_id = ?
                ORDER BY id ASC
                """, (rs, i) -> {
            Map<String, Object> cp = new LinkedHashMap<>();
            cp.put("id", rs.getLong("id"));
            cp.put("barcode", rs.getString("barcode"));
            cp.put("acquiredAt", rs.getDate("acquired_at").toLocalDate().toString());
            cp.put("source", rs.getString("source"));
            cp.put("condition", rs.getString("condition"));
            cp.put("status", rs.getString("status"));
            Timestamp ret = rs.getTimestamp("retired_at");
            cp.put("retiredAt", ret == null ? null : ret.toInstant().toString());
            cp.put("version", rs.getLong("version"));
            return cp;
        }, titleId);
        out.put("copies", copies);
        return out;
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> createTitle(UserPrincipal viewer, Map<String, Object> body) {
        requireLibrarian(viewer);
        String title = requiredString(body, "title", 300, "Tên đầu sách không được để trống.");
        String authors = optString(body, "authors", 300, "");
        String publisher = optString(body, "publisher", 160, "");
        String externalId = nullableString(body.get("externalId"), 64);
        String isbn = nullableString(body.get("isbn"), 32);
        Short publishYear = body.get("publishYear") instanceof Number n ? n.shortValue() : null;
        String category = optString(body, "category", 80, "THAM_KHAO").toUpperCase(Locale.ROOT);
        String subjectId = nullableString(body.get("subjectId"), 32);
        Short grade = body.get("grade") instanceof Number n ? n.shortValue() : null;
        String shelf = nullableString(body.get("shelfLocation"), 64);
        String cover = nullableString(body.get("coverUrl"), 500);
        String desc = nullableString(body.get("description"), 5000);

        Long id = jdbc.queryForObject("""
                INSERT INTO book_titles (external_id, isbn, title, authors, publisher, publish_year, category,
                    subject_id, grade, shelf_location, cover_url, description)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class, externalId, isbn, title, authors, publisher, publishYear,
                category, subjectId, grade, shelf, cover, desc);

        if (body.get("initialCopies") instanceof List<?> rawCopies && !rawCopies.isEmpty()) {
            addCopiesInternal(id, (List<Map<String, Object>>) rawCopies);
        }
        recordAudit(viewer, "BOOK_TITLE_CREATE", id.toString(), "{\"title\":\"" + title.replace("\"", "'") + "\"}");
        return getTitleDetail(viewer, id);
    }

    @Transactional
    public Map<String, Object> updateTitle(UserPrincipal viewer, long titleId, Map<String, Object> body) {
        requireLibrarian(viewer);
        Map<String, Object> existing = getTitleDetail(viewer, titleId);
        String title = body.containsKey("title") ? requiredString(body, "title", 300, "Tên đầu sách không được để trống.") : (String) existing.get("title");
        String authors = body.containsKey("authors") ? optString(body, "authors", 300, "") : (String) existing.get("authors");
        String publisher = body.containsKey("publisher") ? optString(body, "publisher", 160, "") : (String) existing.get("publisher");
        String isbn = body.containsKey("isbn") ? nullableString(body.get("isbn"), 32) : (String) existing.get("isbn");
        Short publishYear = body.containsKey("publishYear")
                ? (body.get("publishYear") instanceof Number n ? n.shortValue() : null)
                : (existing.get("publishYear") instanceof Number n ? n.shortValue() : null);
        String category = body.containsKey("category")
                ? optString(body, "category", 80, "THAM_KHAO").toUpperCase(Locale.ROOT) : (String) existing.get("category");
        String subjectId = body.containsKey("subjectId") ? nullableString(body.get("subjectId"), 32) : (String) existing.get("subjectId");
        Short grade = body.containsKey("grade")
                ? (body.get("grade") instanceof Number n ? n.shortValue() : null)
                : (existing.get("grade") instanceof Number n ? n.shortValue() : null);
        String shelf = body.containsKey("shelfLocation") ? nullableString(body.get("shelfLocation"), 64) : (String) existing.get("shelfLocation");
        String cover = body.containsKey("coverUrl") ? nullableString(body.get("coverUrl"), 500) : (String) existing.get("coverUrl");
        String desc = body.containsKey("description") ? nullableString(body.get("description"), 5000) : (String) existing.get("description");

        jdbc.update("""
                UPDATE book_titles
                SET isbn = ?, title = ?, authors = ?, publisher = ?, publish_year = ?, category = ?,
                    subject_id = ?, grade = ?, shelf_location = ?, cover_url = ?, description = ?,
                    updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, isbn, title, authors, publisher, publishYear, category, subjectId, grade, shelf, cover, desc, titleId);
        recordAudit(viewer, "BOOK_TITLE_UPDATE", Long.toString(titleId), null);
        return getTitleDetail(viewer, titleId);
    }

    @Transactional
    public void softDeleteTitle(UserPrincipal viewer, long titleId) {
        requireLibrarian(viewer);
        getTitleDetail(viewer, titleId);
        Integer borrowed = jdbc.queryForObject(
                "SELECT count(*) FROM book_copies WHERE title_id = ? AND status = 'BORROWED'", Integer.class, titleId);
        if (borrowed != null && borrowed > 0) {
            throw conflict("BOOK_TITLE_HAS_BORROWED_COPIES", "Không thể xóa đầu sách đang có bản sách được mượn.");
        }
        jdbc.update("UPDATE book_titles SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?", titleId);
        jdbc.update("UPDATE book_copies SET status = 'RETIRED', retired_at = CURRENT_TIMESTAMP WHERE title_id = ? AND status = 'AVAILABLE'", titleId);
        recordAudit(viewer, "BOOK_TITLE_DELETE", Long.toString(titleId), null);
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> addCopies(UserPrincipal viewer, long titleId, Map<String, Object> body) {
        requireLibrarian(viewer);
        getTitleDetail(viewer, titleId);
        if (body.get("copies") instanceof List<?> list) {
            addCopiesInternal(titleId, (List<Map<String, Object>>) list);
        } else {
            addCopiesInternal(titleId, List.of(body));
        }
        recordAudit(viewer, "BOOK_COPY_CREATE", Long.toString(titleId), null);
        return getTitleDetail(viewer, titleId);
    }

    private void addCopiesInternal(long titleId, List<Map<String, Object>> items) {
        for (Map<String, Object> cp : items) {
            String barcode = requiredString(cp, "barcode", 64, "Mã vạch bản sách không được để trống.");
            String source = optString(cp, "source", 16, "MUA").toUpperCase(Locale.ROOT);
            String cond = optString(cp, "condition", 16, "GOOD").toUpperCase(Locale.ROOT);
            if (!COPY_SOURCES.contains(source) || !COPY_CONDITIONS.contains(cond)) {
                throw badRequest("INVALID_COPY_FIELDS", "Nguồn sách hoặc tình trạng bản sách không hợp lệ.");
            }
            Integer dup = jdbc.queryForObject("SELECT count(*) FROM book_copies WHERE barcode = ?", Integer.class, barcode);
            if (dup != null && dup > 0) {
                throw conflict("DUPLICATE_BARCODE", "Mã vạch bản sách đã tồn tại: " + barcode);
            }
            jdbc.update("""
                    INSERT INTO book_copies (title_id, barcode, source, condition, status)
                    VALUES (?, ?, ?, ?, 'AVAILABLE')
                    """, titleId, barcode, source, cond);
        }
    }

    @Transactional
    public Map<String, Object> updateCopy(UserPrincipal viewer, long copyId, Map<String, Object> body) {
        requireLibrarian(viewer);
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM book_copies WHERE id = ?", copyId);
        if (rows.isEmpty()) {
            throw notFound("BOOK_COPY_NOT_FOUND", "Không tìm thấy bản sách.");
        }
        Map<String, Object> cur = rows.getFirst();
        if ("BORROWED".equals(cur.get("status"))) {
            throw conflict("LIBRARY_COPY_UNAVAILABLE", "Bản sách đang được mượn; hãy dùng thao tác trả sách hoặc báo mất tại quầy.");
        }
        String cond = body.containsKey("condition")
                ? optString(body, "condition", 16, "GOOD").toUpperCase(Locale.ROOT) : (String) cur.get("condition");
        String st = body.containsKey("status")
                ? optString(body, "status", 16, "AVAILABLE").toUpperCase(Locale.ROOT) : (String) cur.get("status");
        if (!COPY_CONDITIONS.contains(cond) || !COPY_STATUSES.contains(st) || "BORROWED".equals(st)) {
            throw badRequest("INVALID_COPY_STATUS", "Tình trạng hoặc trạng thái bản sách không hợp lệ.");
        }
        Timestamp retiredAt = "RETIRED".equals(st) ? Timestamp.from(Instant.now()) : (Timestamp) cur.get("retired_at");
        jdbc.update("""
                UPDATE book_copies SET condition = ?, status = ?, retired_at = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, cond, st, retiredAt, copyId);
        recordAudit(viewer, "BOOK_COPY_UPDATE", Long.toString(copyId), "{\"status\":\"" + st + "\"}");
        return getTitleDetail(viewer, ((Number) cur.get("title_id")).longValue());
    }

    // --- 3.2 Library Cards & "My Card & Books" Overview ---

    @Transactional
    public Map<String, Object> getMyOverview(UserPrincipal viewer) {
        long userId = viewer.getId();
        List<Map<String, Object>> cards = jdbc.query(CARD_SELECT + " WHERE lc.user_id = ? AND lc.status <> 'REPLACED' ORDER BY lc.id DESC LIMIT 1",
                (rs, i) -> mapCardRow(rs), userId);
        Map<String, Object> card = cards.isEmpty() ? null : cards.getFirst();

        String cardType = card != null ? (String) card.get("cardType") : inferCardType(userId);
        Map<String, Object> rules = loadRulesMap(cardType);

        List<Map<String, Object>> allLoans = queryLoans("WHERE c.user_id = ? ORDER BY l.borrowed_at DESC, l.id DESC", List.of(userId));
        List<Map<String, Object>> activeLoans = allLoans.stream()
                .filter(l -> Set.of("BORROWED", "OVERDUE").contains(String.valueOf(l.get("status"))))
                .toList();

        List<Map<String, Object>> requests = jdbc.query(REQUEST_SELECT + " WHERE lc.user_id = ? ORDER BY lr.requested_at DESC, lr.id DESC LIMIT 30",
                (rs, i) -> mapRequestRow(rs), userId);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("card", card);
        out.put("rules", rules);
        out.put("activeLoans", activeLoans);
        out.put("loanHistory", allLoans);
        out.put("loanRequests", requests);
        out.put("digitalLoans", digitalLibrary.listMyDigitalLoans(viewer));
        return out;
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<Map<String, Object>>> listCards(
            UserPrincipal viewer, String q, String status, String cardType, Long classId, int page, int size) {
        requireLibrarianOrRegistrar(viewer);
        StringBuilder where = new StringBuilder(" WHERE TRUE");
        List<Object> args = new ArrayList<>();
        if (status != null && !status.isBlank()) {
            where.append(" AND lc.status = ?");
            args.add(status.trim().toUpperCase(Locale.ROOT));
        }
        if (cardType != null && !cardType.isBlank()) {
            where.append(" AND lc.card_type = ?");
            args.add(cardType.trim().toUpperCase(Locale.ROOT));
        }
        if (classId != null) {
            where.append(" AND roster.class_id = ?");
            args.add(classId);
        }
        if (q != null && !q.isBlank()) {
            String term = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            where.append(" AND (lower(lc.card_no) LIKE ? OR lower(u.full_name) LIKE ? OR lower(coalesce(u.code,'')) LIKE ? OR lower(coalesce(roster.class_name,'')) LIKE ?)");
            args.add(term);
            args.add(term);
            args.add(term);
            args.add(term);
        }

        Long total = jdbc.queryForObject("SELECT count(*)" + CARD_FROM + where, Long.class, args.toArray());
        long totalEl = total == null ? 0L : total;

        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((long) page * size);
        List<Map<String, Object>> items = jdbc.query(
                CARD_SELECT + where + " ORDER BY (lc.status = 'ACTIVE') DESC, lc.id ASC LIMIT ? OFFSET ?",
                (rs, i) -> mapCardRow(rs), pageArgs.toArray());
        return ApiResponse.ok(items, new PageMeta(page, size, totalEl, (int) ((totalEl + size - 1) / size)));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getCardDetail(UserPrincipal viewer, long cardId) {
        requireLibrarianOrRegistrar(viewer);
        Map<String, Object> card = findCardDtoById(cardId);
        long userId = ((Number) card.get("userId")).longValue();
        List<Map<String, Object>> loans = queryLoans("WHERE c.user_id = ? ORDER BY l.borrowed_at DESC, l.id DESC", List.of(userId));
        Map<String, Object> out = new LinkedHashMap<>(card);
        out.put("activeLoans", loans.stream().filter(l -> Set.of("BORROWED", "OVERDUE").contains(String.valueOf(l.get("status")))).toList());
        out.put("loanHistory", loans);
        return out;
    }

    @Transactional
    public Map<String, Object> issueCard(UserPrincipal viewer, Map<String, Object> body) {
        requireLibrarian(viewer);
        if (!(body.get("userId") instanceof Number uidNum)) {
            throw badRequest("USER_ID_REQUIRED", "Cần truyền userId người được cấp thẻ.");
        }
        long userId = uidNum.longValue();
        Integer userExists = jdbc.queryForObject("SELECT count(*) FROM users WHERE id = ?", Integer.class, userId);
        if (userExists == null || userExists == 0) {
            throw notFound("USER_NOT_FOUND", "Không tìm thấy tài khoản người dùng.");
        }
        Integer existingUnreplaced = jdbc.queryForObject(
                "SELECT count(*) FROM library_cards WHERE user_id = ? AND status <> 'REPLACED'", Integer.class, userId);
        if (existingUnreplaced != null && existingUnreplaced > 0) {
            throw conflict("LIBRARY_CARD_ALREADY_EXISTS", "Người dùng này đã có thẻ thư viện hiệu lực; hãy dùng chức năng gia hạn hoặc cấp lại thẻ.");
        }

        String cardType = body.get("cardType") == null || String.valueOf(body.get("cardType")).isBlank()
                ? inferCardType(userId) : String.valueOf(body.get("cardType")).trim().toUpperCase(Locale.ROOT);
        if (!CARD_TYPES.contains(cardType)) {
            throw badRequest("INVALID_CARD_TYPE", "Loại thẻ không hợp lệ: " + cardType);
        }
        Map<String, Object> rules = loadRulesMap(cardType);
        int validMonths = ((Number) rules.get("cardValidMonths")).intValue();

        String cardNo = body.get("cardNo") == null || String.valueOf(body.get("cardNo")).isBlank()
                ? generateCardNo(cardType, userId) : String.valueOf(body.get("cardNo")).trim().toUpperCase(Locale.ROOT);
        Instant now = Instant.now();
        Instant expires = endOfVnDay(ZonedDateTime.ofInstant(now, VN_ZONE).toLocalDate().plusMonths(validMonths));

        Long cardId = jdbc.queryForObject("""
                INSERT INTO library_cards (card_no, user_id, card_type, status, issued_at, expires_at, issued_by)
                VALUES (?, ?, ?, 'ACTIVE', ?, ?, ?)
                RETURNING id
                """, Long.class, cardNo, userId, cardType, Timestamp.from(now), Timestamp.from(expires), viewer.getId());
        recordAudit(viewer, "LIBRARY_CARD_ISSUE", cardId.toString(), "{\"cardNo\":\"" + cardNo + "\"}");
        return findCardDtoById(cardId);
    }

    @Transactional
    public Map<String, Object> renewCard(UserPrincipal viewer, long cardId) {
        requireLibrarian(viewer);
        Map<String, Object> card = findCardRaw(cardId);
        if ("REPLACED".equals(card.get("status"))) {
            throw conflict("LIBRARY_CARD_REPLACED", "Thẻ đã bị hủy do cấp lại không thể gia hạn.");
        }
        if ("LOCKED".equals(card.get("status"))) {
            throw conflict("LIBRARY_CARD_LOCKED", "Vui lòng mở khóa thẻ trước khi gia hạn.");
        }
        Map<String, Object> rules = loadRulesMap((String) card.get("card_type"));
        int validMonths = ((Number) rules.get("cardValidMonths")).intValue();
        LocalDate baseDate = ((Timestamp) card.get("expires_at")).toInstant().atZone(VN_ZONE).toLocalDate();
        LocalDate todayVn = LocalDate.now(VN_ZONE);
        if (baseDate.isBefore(todayVn)) {
            baseDate = todayVn;
        }
        Instant newExpires = endOfVnDay(baseDate.plusMonths(validMonths));

        jdbc.update("""
                UPDATE library_cards
                SET status = 'ACTIVE', expires_at = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, Timestamp.from(newExpires), cardId);
        recordAudit(viewer, "LIBRARY_CARD_RENEW", Long.toString(cardId), null);
        return findCardDtoById(cardId);
    }

    @Transactional
    public Map<String, Object> lockCard(UserPrincipal viewer, long cardId, String reason) {
        requireLibrarian(viewer);
        Map<String, Object> card = findCardRaw(cardId);
        if ("REPLACED".equals(card.get("status"))) {
            throw conflict("LIBRARY_CARD_REPLACED", "Thẻ đã bị thay thế.");
        }
        String lockReason = (reason == null || reason.isBlank()) ? "Khóa theo quyết định của thủ thư" : reason.trim();
        jdbc.update("""
                UPDATE library_cards
                SET status = 'LOCKED', locked_at = CURRENT_TIMESTAMP, locked_reason = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, lockReason, cardId);
        recordAudit(viewer, "LIBRARY_CARD_LOCK", Long.toString(cardId), "{\"reason\":\"" + lockReason.replace("\"", "'") + "\"}");
        return findCardDtoById(cardId);
    }

    @Transactional
    public Map<String, Object> unlockCard(UserPrincipal viewer, long cardId) {
        requireLibrarian(viewer);
        Map<String, Object> card = findCardRaw(cardId);
        if ("REPLACED".equals(card.get("status"))) {
            throw conflict("LIBRARY_CARD_REPLACED", "Thẻ cũ đã cấp lại không thể mở khóa.");
        }
        Instant expires = ((Timestamp) card.get("expires_at")).toInstant();
        String nextStatus = !isCardExpired(expires) ? "ACTIVE" : "EXPIRED";
        jdbc.update("""
                UPDATE library_cards
                SET status = ?, locked_at = NULL, locked_reason = NULL, updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, nextStatus, cardId);
        recordAudit(viewer, "LIBRARY_CARD_UNLOCK", Long.toString(cardId), "{\"status\":\"" + nextStatus + "\"}");
        return findCardDtoById(cardId);
    }

    @Transactional
    public Map<String, Object> reissueCard(UserPrincipal viewer, long oldCardId, String reason) {
        requireLibrarian(viewer);
        Map<String, Object> oldCard = findCardRaw(oldCardId);
        if ("REPLACED".equals(oldCard.get("status"))) {
            throw conflict("LIBRARY_CARD_REPLACED", "Thẻ này đã được cấp lại trước đó.");
        }
        if ("LOCKED".equals(oldCard.get("status"))) {
            throw conflict("LIBRARY_CARD_LOCKED", "Thẻ đang bị khóa; vui lòng mở khóa thẻ trước khi cấp lại.");
        }
        long userId = ((Number) oldCard.get("user_id")).longValue();
        String cardType = (String) oldCard.get("card_type");
        String note = (reason == null || reason.isBlank()) ? "Cấp lại thẻ do mất/hỏng" : reason.trim();

        // Vô hiệu hoàn toàn thẻ cũ (REPLACED) trước để thỏa mãn partial unique index (user_id WHERE status <> 'REPLACED')
        jdbc.update("""
                UPDATE library_cards
                SET status = 'REPLACED', locked_at = CURRENT_TIMESTAMP, locked_reason = ?,
                    updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, note, oldCardId);

        Map<String, Object> rules = loadRulesMap(cardType);
        int validMonths = ((Number) rules.get("cardValidMonths")).intValue();
        Instant now = Instant.now();
        Instant expires = endOfVnDay(ZonedDateTime.ofInstant(now, VN_ZONE).toLocalDate().plusMonths(validMonths));
        int reissueCount = OptionalInt("SELECT count(*) FROM library_cards WHERE user_id = ?", userId);
        String newCardNo = generateCardNo(cardType, userId) + "-R" + reissueCount;

        Long newId = jdbc.queryForObject("""
                INSERT INTO library_cards (card_no, user_id, card_type, status, issued_at, expires_at, replaced_card_id, issued_by)
                VALUES (?, ?, ?, 'ACTIVE', ?, ?, ?, ?)
                RETURNING id
                """, Long.class, newCardNo, userId, cardType, Timestamp.from(now), Timestamp.from(expires), oldCardId, viewer.getId());

        jdbc.update("""
                UPDATE loan_requests
                SET card_id = ?, version = version + 1
                WHERE card_id = ? AND status IN ('PENDING', 'APPROVED')
                """, newId, oldCardId);

        recordAudit(viewer, "LIBRARY_CARD_REISSUE", newId.toString(), "{\"replacedCardId\":" + oldCardId + ",\"newCardNo\":\"" + newCardNo + "\"}");
        return findCardDtoById(newId);
    }

    // --- 3.3 Loan Requests, Circulation Desk (Checkout / Return), Renew, Lost & Daily Maintenance ---

    @Transactional
    public Map<String, Object> createLoanRequest(UserPrincipal viewer, long titleId, String notes) {
        if (titleId <= 0) {
            throw badRequest("INVALID_TITLE_ID", "Cần truyền mã đầu sách hợp lệ (titleId > 0).");
        }
        Map<String, Object> card = requireUsableCardForUserForUpdate(viewer.getId());
        long cardId = ((Number) card.get("id")).longValue();
        ensureNoOverdueLoans(viewer.getId());
        ensureUnderLoanAndRequestLimit(viewer.getId(), (String) card.get("card_type"));

        Integer avail = jdbc.queryForObject(
                "SELECT count(*) FROM book_copies bc JOIN book_titles bt ON bt.id=bc.title_id WHERE bt.id=? AND bt.deleted_at IS NULL AND bc.status='AVAILABLE'",
                Integer.class, titleId);
        if (avail == null || avail == 0) {
            throw conflict("LIBRARY_COPY_UNAVAILABLE", "Đầu sách hiện không còn bản sách rỗi để đăng ký mượn.");
        }
        Integer dupReq = jdbc.queryForObject(
                "SELECT count(*) FROM loan_requests lr JOIN library_cards lc ON lc.id=lr.card_id WHERE lc.user_id=? AND lr.title_id=? AND lr.status IN ('PENDING','APPROVED')",
                Integer.class, viewer.getId(), titleId);
        if (dupReq != null && dupReq > 0) {
            throw conflict("DUPLICATE_LOAN_REQUEST", "Bạn đang có yêu cầu mượn chờ xử lý cho đầu sách này.");
        }

        Long reqId = jdbc.queryForObject("""
                INSERT INTO loan_requests (card_id, title_id, status, notes)
                VALUES (?, ?, 'PENDING', ?)
                RETURNING id
                """, Long.class, cardId, titleId, nullableString(notes, 1000));
        recordAudit(viewer, "LOAN_REQUEST_CREATE", reqId.toString(), "{\"titleId\":" + titleId + "}");
        return findRequestDtoById(reqId);
    }

    @Transactional
    public Map<String, Object> cancelLoanRequest(UserPrincipal viewer, long requestId) {
        Map<String, Object> req = findRequestRaw(requestId);
        long ownerId = ((Number) req.get("user_id")).longValue();
        if (ownerId != viewer.getId() && !digitalLibrary.isLibrarianOrPrincipal(viewer)) {
            throw forbidden("Bạn không có quyền hủy yêu cầu mượn của người khác.");
        }
        if (!"PENDING".equals(req.get("status")) && !"APPROVED".equals(req.get("status"))) {
            throw conflict("INVALID_REQUEST_STATUS", "Không thể hủy yêu cầu ở trạng thái " + req.get("status") + ".");
        }
        jdbc.update("UPDATE loan_requests SET status='CANCELLED', version=version+1 WHERE id=?", requestId);
        return findRequestDtoById(requestId);
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<Map<String, Object>>> listLoanRequests(UserPrincipal viewer, String status, String q, int page, int size) {
        requireLibrarian(viewer);
        StringBuilder where = new StringBuilder(" WHERE TRUE");
        List<Object> args = new ArrayList<>();
        if (status != null && !status.isBlank()) {
            where.append(" AND lr.status = ?");
            args.add(status.trim().toUpperCase(Locale.ROOT));
        }
        if (q != null && !q.isBlank()) {
            String term = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            where.append(" AND (lower(lc.card_no) LIKE ? OR lower(u.full_name) LIKE ? OR lower(bt.title) LIKE ?)");
            args.add(term);
            args.add(term);
            args.add(term);
        }
        Long total = jdbc.queryForObject("SELECT count(*)" + REQUEST_FROM + where, Long.class, args.toArray());
        long totalEl = total == null ? 0L : total;
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((long) page * size);
        List<Map<String, Object>> items = jdbc.query(REQUEST_SELECT + where + " ORDER BY lr.requested_at DESC, lr.id DESC LIMIT ? OFFSET ?",
                (rs, i) -> mapRequestRow(rs), pageArgs.toArray());
        return ApiResponse.ok(items, new PageMeta(page, size, totalEl, (int) ((totalEl + size - 1) / size)));
    }

    @Transactional
    public Map<String, Object> reviewLoanRequest(UserPrincipal viewer, long requestId, String actionRaw, String notes) {
        requireLibrarian(viewer);
        Map<String, Object> req = findRequestRaw(requestId);
        if (!"PENDING".equals(req.get("status"))) {
            throw conflict("INVALID_REQUEST_STATUS", "Chỉ yêu cầu ở trạng thái PENDING mới được duyệt/từ chối.");
        }
        String action = actionRaw == null ? "" : actionRaw.trim().toUpperCase(Locale.ROOT);
        String nextStatus = switch (action) {
            case "APPROVE", "APPROVED" -> "APPROVED";
            case "REJECT", "REJECTED" -> "REJECTED";
            default -> throw badRequest("INVALID_REVIEW_ACTION", "Thao tác duyệt không hợp lệ: " + actionRaw);
        };
        jdbc.update("""
                UPDATE loan_requests
                SET status = ?, reviewer_id = ?, reviewed_at = CURRENT_TIMESTAMP,
                    notes = COALESCE(?, notes), version = version + 1
                WHERE id = ?
                """, nextStatus, viewer.getId(), nullableString(notes, 1000), requestId);
        recordAudit(viewer, "LOAN_REQUEST_" + nextStatus, Long.toString(requestId), null);
        return findRequestDtoById(requestId);
    }

    @Transactional
    public Map<String, Object> checkoutAtDesk(
            UserPrincipal viewer, String cardNoRaw, String barcodeRaw, Long requestId, Instant borrowedAtOverride) {
        requireLibrarian(viewer);
        String cardNo = cardNoRaw == null ? "" : cardNoRaw.trim();
        String barcode = barcodeRaw == null ? "" : barcodeRaw.trim();
        if (cardNo.isEmpty() || barcode.isEmpty()) {
            throw badRequest("MISSING_SCAN_CODE", "Vui lòng quét đầy đủ mã thẻ và mã vạch bản sách.");
        }

        List<Map<String, Object>> cards = jdbc.queryForList("SELECT * FROM library_cards WHERE upper(card_no) = upper(?) FOR UPDATE", cardNo);
        if (cards.isEmpty()) {
            throw notFound("LIBRARY_CARD_NOT_FOUND", "Không tìm thấy thẻ thư viện có mã: " + cardNo);
        }
        Map<String, Object> card = cards.getFirst();
        validateCardUsable(card);

        long cardId = ((Number) card.get("id")).longValue();
        long userId = ((Number) card.get("user_id")).longValue();
        String cardType = (String) card.get("card_type");
        ensureNoOverdueLoans(userId);
        Map<String, Object> rules = ensureUnderLoanLimit(userId, cardType);

        List<Map<String, Object>> copies = jdbc.queryForList("""
                SELECT bc.*, bt.deleted_at AS title_deleted_at, bt.category AS title_category
                FROM book_copies bc
                JOIN book_titles bt ON bt.id = bc.title_id
                WHERE upper(bc.barcode) = upper(?)
                FOR UPDATE OF bc
                """, barcode);
        if (copies.isEmpty()) {
            throw notFound("BOOK_COPY_NOT_FOUND", "Không tìm thấy bản sách có mã vạch: " + barcode);
        }
        Map<String, Object> copy = copies.getFirst();
        long copyId = ((Number) copy.get("id")).longValue();
        long titleId = ((Number) copy.get("title_id")).longValue();
        String copyStatus = (String) copy.get("status");

        Integer openLoanOnCopy = jdbc.queryForObject(
                "SELECT count(*) FROM loans WHERE copy_id = ? AND status IN ('BORROWED','OVERDUE')", Integer.class, copyId);
        if ((openLoanOnCopy != null && openLoanOnCopy > 0)
                || copy.get("title_deleted_at") != null
                || (!"AVAILABLE".equals(copyStatus) && !"RESERVED".equals(copyStatus))) {
            throw conflict("LIBRARY_COPY_UNAVAILABLE", "Bản sách đang được mượn, đã mất hoặc đã thanh lý.");
        }

        Long matchedRequestId = requestId;
        if (matchedRequestId != null) {
            Map<String, Object> r = findRequestRaw(matchedRequestId);
            if (((Number) r.get("user_id")).longValue() != userId || ((Number) r.get("title_id")).longValue() != titleId) {
                throw badRequest("REQUEST_MISMATCH", "Yêu cầu mượn không khớp với chủ thẻ hoặc đầu sách.");
            }
            String reqSt = String.valueOf(r.get("status"));
            if (!"PENDING".equals(reqSt) && !"APPROVED".equals(reqSt)) {
                throw conflict("INVALID_REQUEST_STATUS", "Yêu cầu mượn đã được xử lý hoặc hủy trước đó (" + reqSt + ").");
            }
        } else {
            List<Long> openReqs = jdbc.queryForList("""
                    SELECT lr.id FROM loan_requests lr
                    JOIN library_cards lc ON lc.id = lr.card_id
                    WHERE lc.user_id = ? AND lr.title_id = ? AND lr.status IN ('APPROVED', 'PENDING')
                    ORDER BY (lr.status = 'APPROVED') DESC, lr.requested_at ASC LIMIT 1
                    """, Long.class, userId, titleId);
            if (!openReqs.isEmpty()) {
                matchedRequestId = openReqs.getFirst();
            }
        }

        int loanDays = ((Number) rules.get("loanDays")).intValue();
        Instant borrowedAt = borrowedAtOverride != null ? borrowedAtOverride : Instant.now();
        Instant dueAt = resolveDueAt(borrowedAt, loanDays, (String) copy.get("title_category"), String.valueOf(rules.get("sgkDueMode")));

        Long loanId = jdbc.queryForObject("""
                INSERT INTO loans (card_id, copy_id, request_id, borrowed_at, due_at, status, handled_by)
                VALUES (?, ?, ?, ?, ?, 'BORROWED', ?)
                RETURNING id
                """, Long.class, cardId, copyId, matchedRequestId, Timestamp.from(borrowedAt), Timestamp.from(dueAt), viewer.getId());

        jdbc.update("UPDATE book_copies SET status = 'BORROWED', updated_at = CURRENT_TIMESTAMP, version = version + 1 WHERE id = ?", copyId);
        if (matchedRequestId != null) {
            jdbc.update("""
                    UPDATE loan_requests
                    SET status = 'FULFILLED', reviewer_id = COALESCE(reviewer_id, ?),
                        reviewed_at = COALESCE(reviewed_at, CURRENT_TIMESTAMP), version = version + 1
                    WHERE id = ?
                    """, viewer.getId(), matchedRequestId);
        }

        recordAudit(viewer, "LIBRARY_CHECKOUT", loanId.toString(), "{\"cardNo\":\"" + card.get("card_no") + "\",\"barcode\":\"" + copy.get("barcode") + "\"}");
        return findLoanDtoById(loanId);
    }

    @Transactional
    public Map<String, Object> returnAtDesk(
            UserPrincipal viewer, String barcodeRaw, Long loanIdInput, String returnConditionRaw, Instant returnedAtOverride, String notes) {
        requireLibrarian(viewer);
        List<Map<String, Object>> rows;
        if (loanIdInput != null) {
            rows = jdbc.queryForList("""
                    SELECT l.*, bc.barcode, bc.condition AS current_condition
                    FROM loans l JOIN book_copies bc ON bc.id = l.copy_id
                    WHERE l.id = ? AND l.status IN ('BORROWED', 'OVERDUE')
                    FOR UPDATE OF l, bc
                    """, loanIdInput);
        } else {
            String barcode = barcodeRaw == null ? "" : barcodeRaw.trim();
            if (barcode.isEmpty()) {
                throw badRequest("BARCODE_REQUIRED", "Vui lòng quét mã vạch bản sách cần trả.");
            }
            rows = jdbc.queryForList("""
                    SELECT l.*, bc.barcode, bc.condition AS current_condition
                    FROM loans l JOIN book_copies bc ON bc.id = l.copy_id
                    WHERE upper(bc.barcode) = upper(?) AND l.status IN ('BORROWED', 'OVERDUE')
                    FOR UPDATE OF l, bc
                    """, barcode);
        }
        if (rows.isEmpty()) {
            if (loanIdInput != null) {
                List<String> loanStates = jdbc.queryForList("SELECT status FROM loans WHERE id = ?", String.class, loanIdInput);
                if (!loanStates.isEmpty()) {
                    if ("LOST".equals(loanStates.getFirst())) {
                        throw conflict("LOAN_REPORTED_LOST", "Bản sách của lượt mượn này đã báo mất, không thể thực hiện trả sách thông thường.");
                    }
                    throw conflict("INVALID_LOAN_STATUS", "Lượt mượn này đã được hoàn trả trước đó.");
                }
            } else if (barcodeRaw != null && !barcodeRaw.trim().isEmpty()) {
                List<String> copyStates = jdbc.queryForList("SELECT status FROM book_copies WHERE upper(barcode) = upper(?)", String.class, barcodeRaw.trim());
                if (!copyStates.isEmpty() && "LOST".equals(copyStates.getFirst())) {
                    throw conflict("LOAN_REPORTED_LOST", "Bản sách này đã báo mất, không thể thực hiện trả sách thông thường.");
                }
            }
            throw notFound("OPEN_LOAN_NOT_FOUND", "Không tìm thấy lượt mượn chưa trả cho mã sách đã quét.");
        }
        Map<String, Object> loan = rows.getFirst();
        long loanId = ((Number) loan.get("id")).longValue();
        long copyId = ((Number) loan.get("copy_id")).longValue();

        String cond = (returnConditionRaw == null || returnConditionRaw.isBlank())
                ? (String) loan.get("current_condition") : returnConditionRaw.trim().toUpperCase(Locale.ROOT);
        if (!COPY_CONDITIONS.contains(cond)) {
            throw badRequest("INVALID_RETURN_CONDITION", "Tình trạng sách trả về không hợp lệ: " + cond);
        }

        Instant dueAt = ((Timestamp) loan.get("due_at")).toInstant();
        Instant returnedAt = returnedAtOverride != null ? returnedAtOverride : Instant.now();
        int lateDays = computeLateDays(dueAt, returnedAt);

        jdbc.update("""
                UPDATE loans
                SET status = 'RETURNED', returned_at = ?, return_condition = ?, late_days = ?,
                    notes = COALESCE(?, notes), handled_by = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, Timestamp.from(returnedAt), cond, lateDays, nullableString(notes, 1000), viewer.getId(), loanId);

        jdbc.update("""
                UPDATE book_copies
                SET status = 'AVAILABLE', condition = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, cond, copyId);

        recordAudit(viewer, "LIBRARY_RETURN", Long.toString(loanId), "{\"lateDays\":" + lateDays + ",\"condition\":\"" + cond + "\"}");
        return findLoanDtoById(loanId);
    }

    @Transactional
    public Map<String, Object> renewLoan(UserPrincipal viewer, long loanId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT l.*, c.user_id, c.card_type, c.status AS card_status, c.expires_at AS card_expires_at, c.locked_reason
                FROM loans l JOIN library_cards c ON c.id = l.card_id
                WHERE l.id = ? FOR UPDATE OF l
                """, loanId);
        if (rows.isEmpty()) {
            throw notFound("LOAN_NOT_FOUND", "Không tìm thấy lượt mượn sách.");
        }
        Map<String, Object> l = rows.getFirst();
        long ownerId = ((Number) l.get("user_id")).longValue();
        if (ownerId != viewer.getId() && !digitalLibrary.isLibrarianOrPrincipal(viewer)) {
            throw forbidden("Bạn không có quyền gia hạn lượt mượn của người khác.");
        }
        String loanStatus = String.valueOf(l.get("status"));
        LocalDate dueDateVn = ((Timestamp) l.get("due_at")).toInstant().atZone(VN_ZONE).toLocalDate();
        if ("OVERDUE".equals(loanStatus) || ("BORROWED".equals(loanStatus) && dueDateVn.isBefore(LocalDate.now(VN_ZONE)))) {
            throw conflict("LIBRARY_LOAN_OVERDUE", "Lượt mượn đã quá hạn nên không thể gia hạn; vui lòng hoàn trả sách tại quầy.");
        }
        if (!"BORROWED".equals(loanStatus)) {
            throw conflict("INVALID_LOAN_STATUS", "Chỉ lượt mượn đang mượn mới có thể gia hạn.");
        }
        Map<String, Object> activeCard = requireUsableCardForUser(ownerId);

        Map<String, Object> rules = loadRulesMap((String) activeCard.get("card_type"));
        int maxRenewals = ((Number) rules.get("maxRenewals")).intValue();
        int renewalDays = ((Number) rules.get("renewalDays")).intValue();
        int curRenew = ((Number) l.get("renew_count")).intValue();
        if (curRenew >= maxRenewals) {
            throw conflict("LIBRARY_RENEWAL_LIMIT_REACHED", "Đã đạt số lần gia hạn tối đa (" + maxRenewals + " lần).");
        }

        Instant newDue = ((Timestamp) l.get("due_at")).toInstant().plus(renewalDays, ChronoUnit.DAYS);
        jdbc.update("""
                UPDATE loans
                SET due_at = ?, renew_count = renew_count + 1, reminder_sent_at = NULL,
                    updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, Timestamp.from(newDue), loanId);
        recordAudit(viewer, "LIBRARY_LOAN_RENEW", Long.toString(loanId), null);
        return findLoanDtoById(loanId);
    }

    @Transactional
    public Map<String, Object> reportLost(UserPrincipal viewer, long loanId, String notes) {
        requireLibrarian(viewer);
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM loans WHERE id = ? FOR UPDATE", loanId);
        if (rows.isEmpty()) {
            throw notFound("LOAN_NOT_FOUND", "Không tìm thấy lượt mượn sách.");
        }
        Map<String, Object> loan = rows.getFirst();
        if (!Set.of("BORROWED", "OVERDUE").contains(String.valueOf(loan.get("status")))) {
            throw conflict("INVALID_LOAN_STATUS", "Chỉ lượt mượn chưa trả mới có thể báo mất sách.");
        }
        long copyId = ((Number) loan.get("copy_id")).longValue();
        Instant dueAt = ((Timestamp) loan.get("due_at")).toInstant();
        int lateDays = computeLateDays(dueAt, Instant.now());

        jdbc.update("""
                UPDATE loans
                SET status = 'LOST', late_days = ?, notes = COALESCE(?, notes),
                    handled_by = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
                WHERE id = ?
                """, lateDays, nullableString(notes, 1000), viewer.getId(), loanId);
        jdbc.update("UPDATE book_copies SET status = 'LOST', updated_at = CURRENT_TIMESTAMP, version = version + 1 WHERE id = ?", copyId);

        recordAudit(viewer, "LIBRARY_LOAN_LOST", Long.toString(loanId), null);
        return findLoanDtoById(loanId);
    }

    @Transactional(readOnly = true)
    public ApiResponse<List<Map<String, Object>>> listLoans(
            UserPrincipal viewer, String status, Boolean overdueOnly, String cardNo, Long userId, Long studentId, String q, int page, int size) {
        requireLibrarianOrRegistrar(viewer);
        StringBuilder where = new StringBuilder(" WHERE TRUE");
        List<Object> args = new ArrayList<>();
        if (Boolean.TRUE.equals(overdueOnly)) {
            where.append(" AND (l.status = 'OVERDUE' OR (l.status = 'BORROWED' AND l.due_at < CURRENT_TIMESTAMP))");
        } else if (status != null && !status.isBlank()) {
            where.append(" AND l.status = ?");
            args.add(status.trim().toUpperCase(Locale.ROOT));
        }
        if (cardNo != null && !cardNo.isBlank()) {
            where.append(" AND upper(c.card_no) = upper(?)");
            args.add(cardNo.trim());
        }
        Long targetUser = studentId != null ? studentId : userId;
        if (targetUser != null) {
            where.append(" AND c.user_id = ?");
            args.add(targetUser);
        }
        if (q != null && !q.isBlank()) {
            String term = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            where.append(" AND (lower(c.card_no) LIKE ? OR lower(u.full_name) LIKE ? OR lower(bc.barcode) LIKE ? OR lower(bt.title) LIKE ?)");
            args.add(term);
            args.add(term);
            args.add(term);
            args.add(term);
        }

        Long total = jdbc.queryForObject("SELECT count(*)" + LOAN_FROM + where, Long.class, args.toArray());
        long totalEl = total == null ? 0L : total;
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((long) page * size);
        List<Map<String, Object>> items = queryLoans(where + " ORDER BY l.borrowed_at DESC, l.id DESC LIMIT ? OFFSET ?", pageArgs);
        return ApiResponse.ok(items, new PageMeta(page, size, totalEl, (int) ((totalEl + size - 1) / size)));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getAdminDashboard(UserPrincipal viewer) {
        requireLibrarian(viewer);
        Map<String, Object> copyCounts = jdbc.queryForMap("""
                SELECT (SELECT count(*) FROM book_titles WHERE deleted_at IS NULL) AS active_titles,
                       count(*) AS total_copies,
                       count(*) FILTER (WHERE status = 'AVAILABLE') AS available_copies,
                       count(*) FILTER (WHERE status = 'BORROWED') AS borrowed_copies,
                       count(*) FILTER (WHERE status = 'LOST') AS lost_copies,
                       count(*) FILTER (WHERE status = 'RETIRED') AS retired_copies
                FROM book_copies
                """);
        Map<String, Object> cardCounts = jdbc.queryForMap("""
                SELECT count(*) FILTER (WHERE status = 'ACTIVE') AS active_cards,
                       count(*) FILTER (WHERE status = 'LOCKED') AS locked_cards,
                       count(*) FILTER (WHERE status = 'EXPIRED') AS expired_cards,
                       count(*) FILTER (WHERE status = 'REPLACED') AS replaced_cards
                FROM library_cards
                """);
        int pendingRequests = OptionalInt("SELECT count(*) FROM loan_requests WHERE status = 'PENDING'");
        int overdueLoans = OptionalInt("SELECT count(*) FROM loans WHERE status = 'OVERDUE' OR (status = 'BORROWED' AND due_at < CURRENT_TIMESTAMP)");

        int activeTitles = ((Number) copyCounts.get("active_titles")).intValue();
        int totalCopies = ((Number) copyCounts.get("total_copies")).intValue();
        int availableCopies = ((Number) copyCounts.get("available_copies")).intValue();
        int borrowedCopies = ((Number) copyCounts.get("borrowed_copies")).intValue();
        int lostOrRetiredCopies = ((Number) copyCounts.get("lost_copies")).intValue()
                + ((Number) copyCounts.get("retired_copies")).intValue();
        int activeCards = ((Number) cardCounts.get("active_cards")).intValue();
        int lockedCards = ((Number) cardCounts.get("locked_cards")).intValue();
        int expiredCards = ((Number) cardCounts.get("expired_cards")).intValue();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("physical", copyCounts);
        out.put("cards", cardCounts);
        out.put("pendingRequests", pendingRequests);
        out.put("overdueLoans", overdueLoans);
        out.put("physicalTitlesCount", activeTitles);
        out.put("totalTitles", activeTitles);
        out.put("totalCopies", totalCopies);
        out.put("availableCopies", availableCopies);
        out.put("borrowedCopies", borrowedCopies);
        out.put("lostOrRetiredCopies", lostOrRetiredCopies);
        out.put("activeCardsCount", activeCards);
        out.put("lockedCardsCount", lockedCards);
        out.put("expiredCardsCount", expiredCards);
        out.put("pendingRequestsCount", pendingRequests);
        out.put("overdueLoansCount", overdueLoans);
        out.put("digitalStatus", digitalLibrary.status());
        return out;
    }

    @Transactional
    public Map<String, Object> runDailyMaintenance() {
        // 1. Chuyển BORROWED đã quá hạn trả sang OVERDUE và cập nhật late_days
        int overdueMarked = jdbc.update("""
                UPDATE loans
                SET status = 'OVERDUE',
                    late_days = GREATEST(0, ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                                           - (due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)),
                    updated_at = CURRENT_TIMESTAMP
                WHERE status = 'BORROWED'
                  AND (due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                """);

        // Cập nhật thêm số ngày trễ mới cho các lượt đang OVERDUE
        jdbc.update("""
                UPDATE loans
                SET late_days = GREATEST(0, ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                                           - (due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date))
                WHERE status = 'OVERDUE'
                """);

        // 2. Chuyển thẻ ACTIVE quá expires_at sang EXPIRED
        int cardsExpired = jdbc.update("""
                UPDATE library_cards
                SET status = 'EXPIRED', updated_at = CURRENT_TIMESTAMP
                WHERE status = 'ACTIVE'
                  AND (expires_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                """);

        // 3. Gửi email nhắc hạn trước 2 ngày qua MailQueue (Mailpit)
        List<Map<String, Object>> dueSoon = jdbc.queryForList("""
                SELECT l.id, l.due_at, u.email, u.full_name, bt.title, bc.barcode
                FROM loans l
                JOIN library_cards c ON c.id = l.card_id
                JOIN users u ON u.id = c.user_id
                JOIN book_copies bc ON bc.id = l.copy_id
                JOIN book_titles bt ON bt.id = bc.title_id
                WHERE l.status = 'BORROWED'
                  AND l.reminder_sent_at IS NULL
                  AND (l.due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                      BETWEEN (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                          AND ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 2)
                """);
        int remindersSent = 0;
        for (Map<String, Object> row : dueSoon) {
            long loanId = ((Number) row.get("id")).longValue();
            String email = (String) row.get("email");
            String dueStr = ((Timestamp) row.get("due_at")).toInstant().atZone(VN_ZONE).toLocalDate().toString();
            if (email != null && !email.isBlank()) {
                String subject = "[Thư viện THPT Phan Văn Hớn] Nhắc hạn trả sách: " + row.get("title");
                String body = "Xin chào " + row.get("full_name") + ",\n\n"
                        + "Cuốn sách \"" + row.get("title") + "\" (mã vạch " + row.get("barcode") + ") "
                        + "sẽ đến hạn trả vào ngày " + dueStr + ". Vui lòng hoàn trả hoặc gia hạn đúng quy định.\n";
                mailQueue.enqueue(email, subject, body, Duration.ofHours(24));
                jdbc.update("UPDATE loans SET reminder_sent_at = CURRENT_TIMESTAMP WHERE id = ?", loanId);
                remindersSent++;
            }
        }
        if (remindersSent > 0) {
            entityManager.flush();
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("overdueMarked", overdueMarked);
        summary.put("cardsExpired", cardsExpired);
        summary.put("remindersSent", remindersSent);
        return summary;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listStudentProfileLibraryItems(long studentId) {
        List<Map<String, Object>> items = new ArrayList<>();
        jdbc.query("""
                SELECT l.id, bc.barcode, bt.external_id, bt.title, l.borrowed_at, l.due_at, l.returned_at, l.late_days, l.status
                FROM loans l
                JOIN library_cards c ON c.id = l.card_id
                JOIN book_copies bc ON bc.id = l.copy_id
                JOIN book_titles bt ON bt.id = bc.title_id
                WHERE c.user_id = ?
                ORDER BY l.borrowed_at DESC, l.id DESC
                """, rs -> {
            Timestamp ret = rs.getTimestamp("returned_at");
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong("id"));
            m.put("kind", "PHYSICAL");
            m.put("bookCode", rs.getString("external_id"));
            m.put("barcode", rs.getString("barcode"));
            m.put("barcodeOrRef", rs.getString("barcode"));
            m.put("title", rs.getString("title"));
            m.put("borrowedAt", rs.getTimestamp("borrowed_at").toInstant().atZone(VN_ZONE).toLocalDate().toString());
            m.put("dueAt", rs.getTimestamp("due_at").toInstant().atZone(VN_ZONE).toLocalDate().toString());
            m.put("returnedAt", ret == null ? null : ret.toInstant().atZone(VN_ZONE).toLocalDate().toString());
            m.put("lateDays", rs.getInt("late_days"));
            m.put("status", rs.getString("status"));
            items.add(m);
        }, studentId);

        jdbc.query("""
                SELECT dl.id, b.post_id, b.book_code, b.title, dl.borrowed_at, dl.due_at, dl.returned_at, dl.status
                FROM lib_digital_loans dl
                JOIN lib_books b ON b.id = dl.book_id
                WHERE dl.user_id = ?
                ORDER BY dl.borrowed_at DESC, dl.id DESC
                """, rs -> {
            Timestamp ret = rs.getTimestamp("returned_at");
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", "D-" + rs.getLong("id"));
            m.put("kind", "DIGITAL");
            m.put("bookCode", rs.getString("book_code"));
            m.put("barcode", "GDL-" + rs.getInt("post_id"));
            m.put("barcodeOrRef", "GDL-" + rs.getInt("post_id"));
            m.put("title", rs.getString("title"));
            m.put("borrowedAt", rs.getTimestamp("borrowed_at").toInstant().atZone(VN_ZONE).toLocalDate().toString());
            m.put("dueAt", rs.getTimestamp("due_at").toInstant().atZone(VN_ZONE).toLocalDate().toString());
            m.put("returnedAt", ret == null ? null : ret.toInstant().atZone(VN_ZONE).toLocalDate().toString());
            m.put("lateDays", 0);
            m.put("status", rs.getString("status"));
            items.add(m);
        }, studentId);

        items.sort(Comparator.comparing((Map<String, Object> m) -> String.valueOf(m.get("borrowedAt"))).reversed());
        return items;
    }

    // --- SQL Projections & Internal Helpers ---

    private static final String TITLE_WITH_COUNTS_SELECT = """
            SELECT bt.*,
                   (SELECT count(*) FROM book_copies bc WHERE bc.title_id = bt.id) AS total_copies,
                   (SELECT count(*) FROM book_copies bc WHERE bc.title_id = bt.id AND bc.status = 'AVAILABLE') AS available_copies,
                   (SELECT count(*) FROM book_copies bc WHERE bc.title_id = bt.id AND bc.status = 'BORROWED') AS borrowed_copies,
                   (SELECT count(*) FROM book_copies bc WHERE bc.title_id = bt.id AND bc.status = 'RESERVED') AS reserved_copies,
                   (SELECT count(*) FROM book_copies bc WHERE bc.title_id = bt.id AND bc.status IN ('LOST', 'RETIRED')) AS lost_retired_copies
            """;

    private static final String CARD_FROM = """
            FROM library_cards lc
            JOIN users u ON u.id = lc.user_id
            JOIN library_rules lr ON lr.card_type = lc.card_type
            LEFT JOIN LATERAL (
                SELECT e.class_id, c.name AS class_name
                FROM enrollments e
                JOIN classes c ON c.id = e.class_id
                JOIN academic_years ay ON ay.id = e.academic_year_id
                WHERE e.student_id = lc.user_id
                ORDER BY ay.is_current DESC, ay.start_date DESC LIMIT 1
            ) roster ON TRUE
            """;

    private static final String CARD_SELECT = """
            SELECT lc.*, u.full_name, u.code AS user_code, roster.class_name,
                   lr.max_loans, lr.loan_days,
                   (SELECT count(*) FROM loans l JOIN library_cards c2 ON c2.id = l.card_id
                    WHERE c2.user_id = lc.user_id AND l.status IN ('BORROWED', 'OVERDUE')) AS active_loans_cnt,
                   (SELECT count(*) FROM loans l JOIN library_cards c2 ON c2.id = l.card_id
                    WHERE c2.user_id = lc.user_id AND (l.status = 'OVERDUE' OR (l.status = 'BORROWED' AND l.due_at < CURRENT_TIMESTAMP))) AS overdue_loans_cnt
            """ + CARD_FROM;

    private static final String REQUEST_FROM = """
            FROM loan_requests lr
            JOIN library_cards lc ON lc.id = lr.card_id
            JOIN users u ON u.id = lc.user_id
            JOIN book_titles bt ON bt.id = lr.title_id
            """;

    private static final String REQUEST_SELECT = """
            SELECT lr.*, lc.card_no, lc.user_id, u.full_name, bt.title AS book_title, bt.isbn
            """ + REQUEST_FROM;

    private static final String LOAN_FROM = """
            FROM loans l
            JOIN library_cards c ON c.id = l.card_id
            JOIN users u ON u.id = c.user_id
            JOIN book_copies bc ON bc.id = l.copy_id
            JOIN book_titles bt ON bt.id = bc.title_id
            """;

    private static Map<String, Object> mapTitleRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        Timestamp del = rs.getTimestamp("deleted_at");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getLong("id"));
        m.put("version", rs.getLong("version"));
        m.put("externalId", rs.getString("external_id"));
        m.put("isbn", rs.getString("isbn"));
        m.put("title", rs.getString("title"));
        m.put("authors", rs.getString("authors"));
        m.put("publisher", rs.getString("publisher"));
        m.put("publishYear", rs.getObject("publish_year") == null ? null : rs.getInt("publish_year"));
        m.put("category", rs.getString("category"));
        m.put("subjectId", rs.getString("subject_id"));
        m.put("grade", rs.getObject("grade") == null ? null : rs.getInt("grade"));
        m.put("shelfLocation", rs.getString("shelf_location"));
        m.put("coverUrl", rs.getString("cover_url"));
        m.put("description", rs.getString("description"));
        m.put("totalCopies", rs.getInt("total_copies"));
        m.put("availableCopies", rs.getInt("available_copies"));
        m.put("borrowedCopies", rs.getInt("borrowed_copies"));
        m.put("reservedCopies", rs.getInt("reserved_copies"));
        m.put("lostOrRetiredCopies", rs.getInt("lost_retired_copies"));
        m.put("deletedAt", del == null ? null : del.toInstant().toString());
        return m;
    }

    private static Map<String, Object> mapCardRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        Timestamp locked = rs.getTimestamp("locked_at");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getLong("id"));
        m.put("version", rs.getLong("version"));
        m.put("cardNo", rs.getString("card_no"));
        m.put("userId", rs.getLong("user_id"));
        m.put("fullName", rs.getString("full_name"));
        m.put("userCode", rs.getString("user_code"));
        m.put("className", rs.getString("class_name"));
        m.put("cardType", rs.getString("card_type"));
        m.put("status", rs.getString("status"));
        m.put("issuedAt", rs.getTimestamp("issued_at").toInstant().toString());
        m.put("expiresAt", rs.getTimestamp("expires_at").toInstant().toString());
        m.put("lockedAt", locked == null ? null : locked.toInstant().toString());
        m.put("lockedReason", rs.getString("locked_reason"));
        m.put("replacedCardId", rs.getObject("replaced_card_id") == null ? null : rs.getLong("replaced_card_id"));
        m.put("maxLoans", rs.getInt("max_loans"));
        m.put("loanDays", rs.getInt("loan_days"));
        m.put("activeLoansCount", rs.getInt("active_loans_cnt"));
        m.put("overdueLoansCount", rs.getInt("overdue_loans_cnt"));
        return m;
    }

    private static Map<String, Object> mapRequestRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        Timestamp rev = rs.getTimestamp("reviewed_at");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", rs.getLong("id"));
        m.put("cardId", rs.getLong("card_id"));
        m.put("cardNo", rs.getString("card_no"));
        m.put("userId", rs.getLong("user_id"));
        m.put("fullName", rs.getString("full_name"));
        m.put("titleId", rs.getLong("title_id"));
        m.put("bookTitle", rs.getString("book_title"));
        m.put("isbn", rs.getString("isbn"));
        m.put("requestedAt", rs.getTimestamp("requested_at").toInstant().toString());
        m.put("status", rs.getString("status"));
        m.put("reviewerId", rs.getObject("reviewer_id") == null ? null : rs.getLong("reviewer_id"));
        m.put("reviewedAt", rev == null ? null : rev.toInstant().toString());
        m.put("notes", rs.getString("notes"));
        return m;
    }

    private List<Map<String, Object>> queryLoans(String whereAndOrder, List<Object> args) {
        String sql = """
                SELECT l.*, c.card_no, c.user_id, u.full_name, bc.barcode, bt.id AS title_id, bt.title AS book_title
                """ + LOAN_FROM + " " + whereAndOrder;
        return jdbc.query(sql, (rs, i) -> {
            Timestamp ret = rs.getTimestamp("returned_at");
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getLong("id"));
            m.put("cardId", rs.getLong("card_id"));
            m.put("cardNo", rs.getString("card_no"));
            m.put("userId", rs.getLong("user_id"));
            m.put("fullName", rs.getString("full_name"));
            m.put("copyId", rs.getLong("copy_id"));
            m.put("barcode", rs.getString("barcode"));
            m.put("titleId", rs.getLong("title_id"));
            m.put("bookTitle", rs.getString("book_title"));
            m.put("requestId", rs.getObject("request_id") == null ? null : rs.getLong("request_id"));
            m.put("borrowedAt", rs.getTimestamp("borrowed_at").toInstant().toString());
            m.put("dueAt", rs.getTimestamp("due_at").toInstant().toString());
            m.put("returnedAt", ret == null ? null : ret.toInstant().toString());
            m.put("renewCount", rs.getInt("renew_count"));
            m.put("returnCondition", rs.getString("return_condition"));
            m.put("lateDays", rs.getInt("late_days"));
            m.put("status", rs.getString("status"));
            m.put("notes", rs.getString("notes"));
            return m;
        }, args.toArray());
    }

    private Map<String, Object> findCardDtoById(long cardId) {
        List<Map<String, Object>> list = jdbc.query(CARD_SELECT + " WHERE lc.id = ?", (rs, i) -> mapCardRow(rs), cardId);
        if (list.isEmpty()) {
            throw notFound("LIBRARY_CARD_NOT_FOUND", "Không tìm thấy thẻ thư viện.");
        }
        return list.getFirst();
    }

    private Map<String, Object> findCardRaw(long cardId) {
        List<Map<String, Object>> list = jdbc.queryForList("SELECT * FROM library_cards WHERE id = ? FOR UPDATE", cardId);
        if (list.isEmpty()) {
            throw notFound("LIBRARY_CARD_NOT_FOUND", "Không tìm thấy thẻ thư viện.");
        }
        return list.getFirst();
    }

    private Map<String, Object> findRequestDtoById(long reqId) {
        List<Map<String, Object>> list = jdbc.query(REQUEST_SELECT + " WHERE lr.id = ?", (rs, i) -> mapRequestRow(rs), reqId);
        if (list.isEmpty()) {
            throw notFound("LOAN_REQUEST_NOT_FOUND", "Không tìm thấy yêu cầu mượn sách.");
        }
        return list.getFirst();
    }

    private Map<String, Object> findRequestRaw(long reqId) {
        List<Map<String, Object>> list = jdbc.queryForList("""
                SELECT lr.*, lc.user_id FROM loan_requests lr
                JOIN library_cards lc ON lc.id = lr.card_id WHERE lr.id = ? FOR UPDATE OF lr
                """, reqId);
        if (list.isEmpty()) {
            throw notFound("LOAN_REQUEST_NOT_FOUND", "Không tìm thấy yêu cầu mượn sách.");
        }
        return list.getFirst();
    }

    private Map<String, Object> findLoanDtoById(long loanId) {
        List<Map<String, Object>> list = queryLoans("WHERE l.id = ?", List.of(loanId));
        if (list.isEmpty()) {
            throw notFound("LOAN_NOT_FOUND", "Không tìm thấy lượt mượn.");
        }
        return list.getFirst();
    }

    private Map<String, Object> requireUsableCardForUser(long userId) {
        List<Map<String, Object>> cards = jdbc.queryForList(
                "SELECT * FROM library_cards WHERE user_id = ? AND status <> 'REPLACED' ORDER BY id DESC LIMIT 1", userId);
        if (cards.isEmpty()) {
            throw notFound("LIBRARY_CARD_NOT_FOUND", "Tài khoản của bạn chưa được cấp thẻ thư viện.");
        }
        Map<String, Object> card = cards.getFirst();
        validateCardUsable(card);
        return card;
    }

    private Map<String, Object> requireUsableCardForUserForUpdate(long userId) {
        List<Map<String, Object>> cards = jdbc.queryForList(
                "SELECT * FROM library_cards WHERE user_id = ? AND status <> 'REPLACED' ORDER BY id DESC LIMIT 1 FOR UPDATE", userId);
        if (cards.isEmpty()) {
            throw notFound("LIBRARY_CARD_NOT_FOUND", "Tài khoản của bạn chưa được cấp thẻ thư viện.");
        }
        Map<String, Object> card = cards.getFirst();
        validateCardUsable(card);
        return card;
    }

    private static Instant endOfVnDay(LocalDate vnDate) {
        return vnDate.atTime(23, 59, 59).atZone(VN_ZONE).toInstant();
    }

    private static boolean isCardExpired(Instant expiresAt) {
        return expiresAt.atZone(VN_ZONE).toLocalDate().isBefore(LocalDate.now(VN_ZONE));
    }

    private void validateCardUsable(Map<String, Object> card) {
        String st = String.valueOf(card.get("status"));
        if ("REPLACED".equals(st)) {
            throw conflict("LIBRARY_CARD_REPLACED", "Thẻ thư viện này đã bị vô hiệu hóa do đã cấp lại thẻ mới.");
        }
        if ("LOCKED".equals(st)) {
            String reason = card.get("locked_reason") == null ? "" : (" (" + card.get("locked_reason") + ")");
            throw conflict("LIBRARY_CARD_LOCKED", "Thẻ thư viện đang bị khóa" + reason + ".");
        }
        Instant expires = ((Timestamp) card.get("expires_at")).toInstant();
        if ("EXPIRED".equals(st) || isCardExpired(expires)) {
            throw conflict("LIBRARY_CARD_EXPIRED", "Thẻ thư viện đã hết hạn sử dụng.");
        }
        if (!"ACTIVE".equals(st)) {
            throw conflict("LIBRARY_CARD_INACTIVE", "Thẻ thư viện đang ở trạng thái chờ kích hoạt.");
        }
    }

    private void ensureNoOverdueLoans(long userId) {
        int overdueCnt = OptionalInt("""
                SELECT count(*) FROM loans l
                JOIN library_cards c ON c.id = l.card_id
                WHERE c.user_id = ?
                  AND (l.status = 'OVERDUE'
                       OR (l.status = 'BORROWED'
                           AND (l.due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date))
                """, userId);
        if (overdueCnt > 0) {
            throw conflict("LIBRARY_HAS_OVERDUE_LOANS",
                    "Bạn đang giữ sách quá hạn chưa trả (" + overdueCnt + " cuốn). Vui lòng hoàn trả sách quá hạn trước khi mượn tiếp.");
        }
    }

    private Map<String, Object> ensureUnderLoanLimit(long userId, String cardType) {
        Map<String, Object> rules = loadRulesMap(cardType);
        int maxLoans = ((Number) rules.get("maxLoans")).intValue();
        int openLoans = OptionalInt("""
                SELECT count(*) FROM loans l
                JOIN library_cards c ON c.id = l.card_id
                WHERE c.user_id = ? AND l.status IN ('BORROWED', 'OVERDUE')
                """, userId);
        if (openLoans >= maxLoans) {
            throw conflict("LIBRARY_MAX_LOANS_EXCEEDED",
                    "Đã đạt số sách mượn tối đa theo quy định (" + maxLoans + " cuốn). Vui lòng trả sách trước khi mượn tiếp.");
        }
        return rules;
    }

    private void ensureUnderLoanAndRequestLimit(long userId, String cardType) {
        Map<String, Object> rules = ensureUnderLoanLimit(userId, cardType);
        int maxLoans = ((Number) rules.get("maxLoans")).intValue();
        int openLoans = OptionalInt("""
                SELECT count(*) FROM loans l
                JOIN library_cards c ON c.id = l.card_id
                WHERE c.user_id = ? AND l.status IN ('BORROWED', 'OVERDUE')
                """, userId);
        int openRequests = OptionalInt("""
                SELECT count(*) FROM loan_requests lr
                JOIN library_cards c ON c.id = lr.card_id
                WHERE c.user_id = ? AND lr.status IN ('PENDING', 'APPROVED')
                """, userId);
        if (openLoans + openRequests >= maxLoans) {
            throw conflict("LIBRARY_MAX_LOANS_EXCEEDED",
                    "Tổng số sách đang mượn và yêu cầu chờ lấy đã đạt hạn mức tối đa (" + maxLoans + " cuốn).");
        }
    }

    private Map<String, Object> loadRulesMap(String cardType) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM library_rules WHERE card_type = ?", cardType);
        Map<String, Object> r = rows.isEmpty() ? Map.of("card_type", cardType, "max_loans", 3, "loan_days", 14,
                "max_renewals", 1, "renewal_days", 7, "card_valid_months", 12) : rows.getFirst();
        String sgkDueMode = loadSgkDueMode();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cardType", r.get("card_type"));
        out.put("maxLoans", ((Number) r.get("max_loans")).intValue());
        out.put("loanDays", ((Number) r.get("loan_days")).intValue());
        out.put("maxRenewals", ((Number) r.get("max_renewals")).intValue());
        out.put("renewalDays", ((Number) r.get("renewal_days")).intValue());
        out.put("cardValidMonths", ((Number) r.get("card_valid_months")).intValue());
        out.put("sgkDueMode", sgkDueMode);
        return out;
    }

    private String loadSgkDueMode() {
        List<String> vals = jdbc.queryForList(
                "SELECT value_json->>'sgkDueMode' FROM lib_settings WHERE key = 'circulation_policy'", String.class);
        if (!vals.isEmpty() && vals.getFirst() != null && !vals.getFirst().isBlank()) {
            return vals.getFirst().trim().toUpperCase(Locale.ROOT);
        }
        return "ACADEMIC_YEAR_END";
    }

    private Instant resolveDueAt(Instant borrowedAt, int loanDays, String category, String sgkDueMode) {
        Instant standardDue = borrowedAt.plus(loanDays, ChronoUnit.DAYS);
        if (!"SGK".equalsIgnoreCase(category) || !"ACADEMIC_YEAR_END".equalsIgnoreCase(sgkDueMode)) {
            return standardDue;
        }
        LocalDate borrowDate = borrowedAt.atZone(VN_ZONE).toLocalDate();
        List<java.sql.Date> endDates = jdbc.queryForList("""
                SELECT end_date FROM academic_years
                WHERE start_date <= ? AND end_date >= ?
                ORDER BY is_current DESC, end_date DESC LIMIT 1
                """, java.sql.Date.class, java.sql.Date.valueOf(borrowDate), java.sql.Date.valueOf(borrowDate));
        if (endDates.isEmpty()) {
            endDates = jdbc.queryForList(
                    "SELECT end_date FROM academic_years WHERE is_current ORDER BY end_date DESC LIMIT 1",
                    java.sql.Date.class);
        }
        if (!endDates.isEmpty() && endDates.getFirst() != null) {
            Instant yearEndDue = endDates.getFirst().toLocalDate().atTime(16, 30).atZone(VN_ZONE).toInstant();
            if (yearEndDue.isAfter(standardDue)) {
                return yearEndDue;
            }
        }
        return standardDue;
    }

    private String inferCardType(long userId) {
        if (OptionalInt("SELECT count(*) FROM students WHERE id = ?", userId) > 0) {
            return "STUDENT";
        }
        List<String> positions = jdbc.queryForList("SELECT position FROM staff_profiles WHERE user_id = ?", String.class, userId);
        if (!positions.isEmpty() && "NHAN_VIEN".equals(positions.getFirst())) {
            return "STAFF";
        }
        return "TEACHER";
    }

    private static String generateCardNo(String cardType, long userId) {
        String prefix = switch (cardType) {
            case "STUDENT" -> "TV-HS-";
            case "TEACHER" -> "TV-GV-";
            default -> "TV-NV-";
        };
        return prefix + String.format("%05d", userId);
    }

    public static int computeLateDays(Instant dueAt, Instant returnedAt) {
        LocalDate dueDate = dueAt.atZone(VN_ZONE).toLocalDate();
        LocalDate retDate = returnedAt.atZone(VN_ZONE).toLocalDate();
        return (int) Math.max(0L, ChronoUnit.DAYS.between(dueDate, retDate));
    }

    private void requireLibrarian(UserPrincipal viewer) {
        if (!digitalLibrary.isLibrarianOrPrincipal(viewer)) {
            throw forbidden("Chỉ Thủ thư hoặc Ban Giám hiệu mới có quyền thực hiện nghiệp vụ quản lý thư viện.");
        }
    }

    private void requireLibrarianOrRegistrar(UserPrincipal viewer) {
        if (!digitalLibrary.isLibrarianOrPrincipal(viewer) && !academic.schoolReader(viewer)) {
            throw forbidden("Bạn không có quyền tra cứu quản trị thư viện.");
        }
    }

    private int OptionalInt(String sql, Object... args) {
        Integer v = jdbc.queryForObject(sql, Integer.class, args);
        return v == null ? 0 : v;
    }

    private void recordAudit(UserPrincipal viewer, String action, String resourceId, String metadata) {
        audit.record(viewer != null && viewer.getId() != null ? viewer.getId().toString() : "SYSTEM",
                null, action, "PHYSICAL_LIBRARY", resourceId, null, null, metadata, "SUCCESS");
    }

    private static String requiredString(Map<String, Object> body, String key, int maxLen, String errMsg) {
        String s = nullableString(body.get(key), maxLen);
        if (s == null) {
            throw badRequest("MISSING_REQUIRED_FIELD", errMsg);
        }
        return s;
    }

    private static String optString(Map<String, Object> body, String key, int maxLen, String fallback) {
        String s = nullableString(body.get(key), maxLen);
        return s == null ? fallback : s;
    }

    private static String nullableString(Object val, int maxLen) {
        if (val == null) return null;
        String s = String.valueOf(val).trim();
        if (s.isEmpty()) return null;
        return s.length() <= maxLen ? s : s.substring(0, maxLen);
    }

    private static AppException forbidden(String msg) {
        return new AppException(HttpStatus.FORBIDDEN, "LIBRARY_FORBIDDEN", msg);
    }

    private static AppException notFound(String code, String msg) {
        return new AppException(HttpStatus.NOT_FOUND, code, msg);
    }

    private static AppException conflict(String code, String msg) {
        return new AppException(HttpStatus.CONFLICT, code, msg);
    }

    private static AppException badRequest(String code, String msg) {
        return new AppException(HttpStatus.BAD_REQUEST, code, msg);
    }
}
