package vn.edu.thptphanvanhon.backend.modules.transfer;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.library.DigitalLibraryService;
import vn.edu.thptphanvanhon.backend.modules.library.PhysicalLibraryService;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit.Styles;
import vn.edu.thptphanvanhon.backend.modules.transfer.TransferDtos.*;

import java.io.IOException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LibraryExcelService {

    private static final Map<String, String> CATEGORY_LABELS = Map.of(
            "SGK", "Sách giáo khoa",
            "THAM_KHAO", "Sách tham khảo",
            "VAN_HOC", "Văn học",
            "KHOA_HOC", "Khoa học",
            "KY_NANG", "Kỹ năng"
    );
    private static final Set<String> VALID_SOURCES = Set.of("MUA", "TANG", "KHAC");

    private final JdbcTemplate jdbc;
    private final EntityManager entityManager;
    private final DigitalLibraryService digitalLibrary;
    private final AuditService audit;

    private void requireLibrarianOrBgh(UserPrincipal viewer) {
        if (!digitalLibrary.isLibrarianOrPrincipal(viewer)) {
            throw new AppException(HttpStatus.FORBIDDEN, "LIBRARY_FORBIDDEN",
                    "Chỉ Thủ thư hoặc Ban Giám hiệu mới có quyền thực hiện nghiệp vụ nhập/xuất Excel thư viện.");
        }
    }

    // --- 4.1 Template ---

    public ResponseEntity<byte[]> exportBooksTemplate(UserPrincipal viewer) {
        requireLibrarianOrBgh(viewer);
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);

            Sheet sheet = wb.createSheet("Danh muc sach");
            ExcelStyleKit.setText(sheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN — THƯ VIỆN", styles.schoolHeader());
            ExcelStyleKit.setText(sheet.createRow(1), 0, "BIỂU MẪU NHẬP DANH MỤC SÁCH GIẤY TỪ EXCEL", styles.titleHeader());
            ExcelStyleKit.setText(sheet.createRow(2), 0,
                    "Hướng dẫn: Điền dữ liệu từ dòng 7 trở xuống. Các cột có dấu (*) là bắt buộc. Trùng ISBN hoặc (Tên sách + Tác giả) đã có trong kho sẽ cộng thêm bản sách mới.",
                    styles.noteItalic());
            ExcelStyleKit.setText(sheet.createRow(3), 0,
                    "Thể loại hợp lệ: SGK, THAM_KHAO, VAN_HOC, KHOA_HOC, KY_NANG | Nguồn sách: MUA (mặc định), TANG, KHAC",
                    styles.metaText());

            String[] headers = {
                    "STT", "Tên sách (*)", "Tác giả", "Nhà xuất bản", "Năm XB", "ISBN",
                    "Thể loại (*)", "Mã môn", "Khối", "Vị trí kệ", "Số bản (*)", "Nguồn sách"
            };
            Row hRow = sheet.createRow(5);
            hRow.setHeightInPoints(26f);
            for (int c = 0; c < headers.length; c++) {
                ExcelStyleKit.setText(hRow, c, headers[c], styles.tableHeader());
            }

            int[] widths = {6, 34, 24, 24, 10, 18, 16, 12, 8, 15, 11, 13};
            for (int c = 0; c < widths.length; c++) {
                sheet.setColumnWidth(c, widths[c] * 256);
            }

            Sheet guide = wb.createSheet("Huong dan & Vi du");
            ExcelStyleKit.setText(guide.createRow(0), 0, "HƯỚNG DẪN ĐIỀN MẪU & DÒNG VÍ DỤ THAM KHẢO", styles.titleHeader());
            ExcelStyleKit.setText(guide.createRow(1), 0,
                    "Lưu ý: Không sửa tên cột tiêu đề ở trang 'Danh muc sach'. Trang này chỉ dùng để tra cứu mã hợp lệ.",
                    styles.noteItalic());

            Row gh = guide.createRow(3);
            gh.setHeightInPoints(24f);
            for (int c = 0; c < headers.length; c++) {
                ExcelStyleKit.setText(gh, c, headers[c], styles.tableHeader());
            }
            Object[][] samples = {
                    {1, "Chuyên đề bồi dưỡng Toán 10", "Trần Nam Dũng", "NXB Giáo dục Việt Nam", 2025, "978-604-0-39101-8", "THAM_KHAO", "TOAN", 10, "Kệ A1-T2", 5, "MUA"},
                    {2, "Ngữ văn 11 Tập 1 (Chân trời sáng tạo)", "Nguyễn Thành Thi", "NXB Giáo dục Việt Nam", 2024, "978-604-0-35210-1", "SGK", "VAN", 11, "Kệ SGK-11", 10, "MUA"},
                    {3, "Tuổi trẻ đáng giá bao nhiêu", "Rosie Nguyễn", "NXB Hội Nhà Văn", 2023, "978-604-53-7189-3", "KY_NANG", "", "", "Kệ KN-01", 3, "TANG"}
            };
            for (int i = 0; i < samples.length; i++) {
                Row r = guide.createRow(4 + i);
                for (int c = 0; c < samples[i].length; c++) {
                    Object v = samples[i][c];
                    if (v instanceof Integer n) {
                        ExcelStyleKit.setInt(r, c, n, styles.integerCell());
                    } else {
                        ExcelStyleKit.setText(r, c, String.valueOf(v), c == 1 ? styles.leftText() : styles.centerText());
                    }
                }
            }
            for (int c = 0; c < widths.length; c++) {
                guide.setColumnWidth(c, widths[c] * 256);
            }

            return ExcelStyleKit.toXlsxResponse(wb, "mau-nhap-sach-thu-vien");
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể tạo tệp mẫu danh mục sách.");
        }
    }

    // --- 4.2 & 4.3 Preview and Confirm Books Import ---

    public BookImportPreviewDto previewBooksImport(MultipartFile file, UserPrincipal viewer) {
        requireLibrarianOrBgh(viewer);
        byte[] bytes = ExcelStyleKit.readUploadedBytes(file);
        String previewToken = ExcelStyleKit.sha256Hex("LIBRARY_BOOKS_IMPORT|", bytes);
        return parseAndValidateBooks(bytes, previewToken);
    }

    @Transactional
    public BookImportResultDto confirmBooksImport(String previewToken, MultipartFile file, UserPrincipal viewer) {
        requireLibrarianOrBgh(viewer);
        byte[] bytes = ExcelStyleKit.readUploadedBytes(file);
        String expectedToken = ExcelStyleKit.sha256Hex("LIBRARY_BOOKS_IMPORT|", bytes);
        ExcelStyleKit.verifyPreviewToken(expectedToken, previewToken);

        jdbc.queryForObject("SELECT pg_advisory_xact_lock(hashtext(?))", Object.class, expectedToken);
        Integer already = jdbc.queryForObject(
                "SELECT count(*) FROM audit_logs WHERE action = 'BOOK_EXCEL_IMPORTED' AND resource_id = ?",
                Integer.class, expectedToken);
        if (already != null && already > 0) {
            throw new AppException(HttpStatus.CONFLICT, "ALREADY_IMPORTED",
                    "Tệp danh mục sách này đã được xác nhận nhập trước đó. Hệ thống chặn nhập lại để tránh nhân đôi bản sách.");
        }

        BookImportPreviewDto preview = parseAndValidateBooks(bytes, expectedToken);
        if (!preview.canImport()) {
            String summary = !preview.fileErrors().isEmpty()
                    ? String.join("; ", preview.fileErrors())
                    : "Tệp Excel có " + preview.errorRowCount() + " dòng lỗi. Không nhập bất kỳ đầu sách nào.";
            throw new AppException(HttpStatus.valueOf(422), "IMPORT_VALIDATION_FAILED", summary);
        }

        int createdTitles = 0;
        int updatedTitles = 0;
        int createdCopies = 0;
        List<Long> touchedTitleIds = new ArrayList<>();

        for (BookImportRowDto row : preview.rows()) {
            Long titleId;
            if ("ADD_COPIES".equals(row.action()) && row.existingTitleId() != null) {
                titleId = row.existingTitleId();
                jdbc.update("""
                        UPDATE book_titles
                        SET shelf_location = COALESCE(shelf_location, ?),
                            updated_at = CURRENT_TIMESTAMP,
                            version = version + 1
                        WHERE id = ?
                        """, row.shelfLocation(), titleId);
                updatedTitles++;
            } else {
                titleId = jdbc.queryForObject("""
                        INSERT INTO book_titles (isbn, title, authors, publisher, publish_year, category,
                                                 subject_id, grade, shelf_location)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        RETURNING id
                        """, Long.class,
                        row.isbn(),
                        row.title(),
                        row.authors() == null ? "" : row.authors(),
                        row.publisher() == null ? "" : row.publisher(),
                        row.publishYear() == null ? null : row.publishYear().shortValue(),
                        row.category(),
                        row.subjectId(),
                        row.grade() == null ? null : row.grade().shortValue(),
                        row.shelfLocation());
                createdTitles++;
            }
            touchedTitleIds.add(titleId);
            createdCopies += insertGeneratedCopies(titleId, row.copiesCount(), row.source());
        }

        String auditJson = "{\"createdTitles\":" + createdTitles
                + ",\"updatedTitles\":" + updatedTitles
                + ",\"createdCopies\":" + createdCopies + "}";
        audit.record(viewer.getId().toString(), "USER", "BOOK_EXCEL_IMPORTED", "PHYSICAL_LIBRARY",
                expectedToken, null, null, auditJson, "SUCCESS");
        entityManager.flush();

        return new BookImportResultDto(createdTitles, updatedTitles, createdCopies, touchedTitleIds);
    }

    private int insertGeneratedCopies(Long titleId, int count, String source) {
        Integer existingTotal = jdbc.queryForObject(
                "SELECT count(*) FROM book_copies WHERE title_id = ?", Integer.class, titleId);
        int seq = (existingTotal == null ? 0 : existingTotal) + 1;
        String src = source == null || source.isBlank() ? "MUA" : source;
        for (int i = 0; i < count; i++) {
            String barcode;
            while (true) {
                barcode = String.format("TVB-%04d-%03d", titleId, seq++);
                Integer dup = jdbc.queryForObject(
                        "SELECT count(*) FROM book_copies WHERE upper(barcode) = upper(?)", Integer.class, barcode);
                if (dup == null || dup == 0) {
                    break;
                }
            }
            jdbc.update("""
                    INSERT INTO book_copies (title_id, barcode, source, condition, status)
                    VALUES (?, ?, ?, 'NEW', 'AVAILABLE')
                    """, titleId, barcode, src);
        }
        return count;
    }

    private BookImportPreviewDto parseAndValidateBooks(byte[] bytes, String previewToken) {
        Map<String, String> subjectMap = loadSubjectLookup();
        Map<String, Long> existingByIsbn = new HashMap<>();
        Map<String, Long> existingByTitleAuthor = new HashMap<>();
        jdbc.query("""
                SELECT id, isbn, title, authors
                FROM book_titles
                WHERE deleted_at IS NULL
                ORDER BY id ASC
                """, rs -> {
            long id = rs.getLong(1);
            String isbn = normalizeIsbnKey(rs.getString(2));
            if (!isbn.isEmpty()) {
                existingByIsbn.putIfAbsent(isbn, id);
            }
            String taKey = normalizeTitleAuthorKey(rs.getString(3), rs.getString(4));
            if (!taKey.isEmpty()) {
                existingByTitleAuthor.putIfAbsent(taKey, id);
            }
        });

        try (XSSFWorkbook wb = ExcelStyleKit.openXlsx(bytes)) {
            if (wb.getNumberOfSheets() == 0) {
                throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EXCEL_FILE", "Tệp Excel không có trang tính nào.");
            }
            Sheet sheet = wb.getSheet("Danh muc sach");
            if (sheet == null) {
                sheet = wb.getSheetAt(0);
            }
            FormulaEvaluator evaluator = wb.getCreationHelper().createFormulaEvaluator();

            int headerRowIdx = findBookHeaderRow(sheet, evaluator);
            if (headerRowIdx < 0) {
                throw new AppException(HttpStatus.BAD_REQUEST, "MISSING_REQUIRED_COLUMNS",
                        "Không tìm thấy dòng tiêu đề cột bắt buộc: Tên sách (*), Thể loại (*), Số bản (*)");
            }
            Row headerRow = sheet.getRow(headerRowIdx);
            Map<String, Integer> colMap = new HashMap<>();
            for (int c = 0; c < Math.max(headerRow.getLastCellNum(), 20); c++) {
                String raw = ExcelStyleKit.readCellString(headerRow.getCell(c), evaluator);
                if (!raw.isEmpty()) {
                    colMap.putIfAbsent(normCol(raw), c);
                }
            }

            Integer titleCol = findCol(colMap, "TEN SACH (*)", "TEN SACH");
            Integer catCol = findCol(colMap, "THE LOAI (*)", "THE LOAI");
            Integer copiesCol = findCol(colMap, "SO BAN (*)", "SO BAN");
            List<String> missing = new ArrayList<>();
            if (titleCol == null) missing.add("Tên sách (*)");
            if (catCol == null) missing.add("Thể loại (*)");
            if (copiesCol == null) missing.add("Số bản (*)");
            if (!missing.isEmpty()) {
                throw new AppException(HttpStatus.BAD_REQUEST, "MISSING_REQUIRED_COLUMNS",
                        "Tệp Excel thiếu các cột bắt buộc: " + String.join(", ", missing));
            }

            Integer authorsCol = findCol(colMap, "TAC GIA");
            Integer pubCol = findCol(colMap, "NHA XUAT BAN", "NXB");
            Integer yearCol = findCol(colMap, "NAM XB", "NAM XUAT BAN");
            Integer isbnCol = findCol(colMap, "ISBN");
            Integer subjCol = findCol(colMap, "MA MON", "MON", "MON HOC");
            Integer gradeCol = findCol(colMap, "KHOI", "KHOI LOP");
            Integer shelfCol = findCol(colMap, "VI TRI KE", "KE SACH", "KE");
            Integer sourceCol = findCol(colMap, "NGUON SACH", "NGUON");

            int maxCol = colMap.values().stream().mapToInt(Integer::intValue).max().orElse(12);
            List<BookImportRowDto> rows = new ArrayList<>();
            List<String> fileErrors = new ArrayList<>();
            Set<String> fileIsbns = new HashSet<>();
            Set<String> fileTitleAuthors = new HashSet<>();

            int validRowCount = 0;
            int errorRowCount = 0;
            int newTitlesCount = 0;
            int matchedExistingCount = 0;
            int totalCopiesToCreate = 0;

            for (int r = headerRowIdx + 1; r <= sheet.getLastRowNum(); r++) {
                Row row = sheet.getRow(r);
                if (ExcelStyleKit.isRowBlank(row, maxCol, evaluator)) {
                    continue;
                }
                int excelRowNumber = r + 1;
                List<String> errs = new ArrayList<>();

                String title = readCol(row, titleCol, evaluator);
                String authors = readCol(row, authorsCol, evaluator);
                String publisher = readCol(row, pubCol, evaluator);
                String rawYear = readCol(row, yearCol, evaluator);
                String isbn = readCol(row, isbnCol, evaluator);
                String rawCategory = readCol(row, catCol, evaluator);
                String rawSubject = readCol(row, subjCol, evaluator);
                String rawGrade = readCol(row, gradeCol, evaluator);
                String shelf = readCol(row, shelfCol, evaluator);
                String rawCopies = readCol(row, copiesCol, evaluator);
                String rawSource = readCol(row, sourceCol, evaluator);

                if (title.isEmpty()) {
                    errs.add("Thiếu Tên sách");
                } else if (title.length() > 300) {
                    errs.add("Tên sách vượt quá 300 ký tự");
                }

                Integer publishYear = null;
                if (!rawYear.isEmpty()) {
                    try {
                        int y = Integer.parseInt(rawYear);
                        if (y < 1900 || y > 2100) {
                            errs.add("Năm XB '" + rawYear + "' phải nằm trong khoảng 1900–2100");
                        } else {
                            publishYear = y;
                        }
                    } catch (NumberFormatException ex) {
                        errs.add("Năm XB '" + rawYear + "' không phải số nguyên hợp lệ");
                    }
                }

                String category = parseCategory(rawCategory);
                if (category == null) {
                    errs.add("Thể loại '" + rawCategory + "' không hợp lệ (chỉ nhận SGK, THAM_KHAO, VAN_HOC, KHOA_HOC, KY_NANG)");
                }

                String subjectId = null;
                if (!rawSubject.isEmpty()) {
                    subjectId = subjectMap.get(normCol(rawSubject));
                    if (subjectId == null) {
                        errs.add("Mã môn '" + rawSubject + "' không tồn tại trong hệ thống");
                    }
                }

                Integer grade = null;
                if (!rawGrade.isEmpty()) {
                    try {
                        int g = Integer.parseInt(rawGrade);
                        if (g < 10 || g > 12) {
                            errs.add("Khối '" + rawGrade + "' chỉ nhận 10, 11 hoặc 12");
                        } else {
                            grade = g;
                        }
                    } catch (NumberFormatException ex) {
                        errs.add("Khối '" + rawGrade + "' không phải số nguyên hợp lệ");
                    }
                }

                Integer copiesCount = null;
                if (rawCopies.isEmpty()) {
                    errs.add("Thiếu Số bản");
                } else {
                    try {
                        int cp = Integer.parseInt(rawCopies);
                        if (cp < 1 || cp > 200) {
                            errs.add("Số bản '" + rawCopies + "' phải từ 1 đến 200");
                        } else {
                            copiesCount = cp;
                        }
                    } catch (NumberFormatException ex) {
                        errs.add("Số bản '" + rawCopies + "' phải là số nguyên từ 1 đến 200");
                    }
                }

                String source = parseSource(rawSource);
                if (source == null) {
                    errs.add("Nguồn sách '" + rawSource + "' không hợp lệ (chỉ nhận MUA, TANG, KHAC)");
                }

                String isbnKey = normalizeIsbnKey(isbn);
                if (!isbnKey.isEmpty() && !fileIsbns.add(isbnKey)) {
                    errs.add("Trùng ISBN '" + isbn + "' với dòng khác trong cùng tệp Excel");
                }
                String taKey = normalizeTitleAuthorKey(title, authors);
                if (!taKey.isEmpty() && !fileTitleAuthors.add(taKey)) {
                    errs.add("Trùng đầu sách '" + title + "' cùng tác giả trong cùng tệp Excel");
                }

                Long existingTitleId = null;
                if (!isbnKey.isEmpty()) {
                    existingTitleId = existingByIsbn.get(isbnKey);
                }
                if (existingTitleId == null && !taKey.isEmpty()) {
                    existingTitleId = existingByTitleAuthor.get(taKey);
                }

                String action = existingTitleId != null ? "ADD_COPIES" : "CREATE_TITLE";
                String actionLabel = existingTitleId != null
                        ? "Cộng thêm bản sách vào đầu sách đã có (#" + existingTitleId + ")"
                        : "Tạo đầu sách mới";

                boolean rowValid = errs.isEmpty();
                if (rowValid) {
                    validRowCount++;
                    if (existingTitleId != null) {
                        matchedExistingCount++;
                    } else {
                        newTitlesCount++;
                    }
                    totalCopiesToCreate += copiesCount;
                } else {
                    errorRowCount++;
                }

                rows.add(new BookImportRowDto(
                        excelRowNumber,
                        title,
                        authors,
                        publisher,
                        publishYear,
                        isbn.isEmpty() ? null : isbn,
                        category,
                        category == null ? rawCategory : CATEGORY_LABELS.get(category),
                        subjectId,
                        grade,
                        shelf.isEmpty() ? null : shelf,
                        copiesCount,
                        source == null ? rawSource : source,
                        action,
                        actionLabel,
                        existingTitleId,
                        rowValid,
                        errs));
            }

            if (rows.isEmpty()) {
                fileErrors.add("Tệp Excel chưa có dòng dữ liệu sách nào.");
            }
            boolean valid = fileErrors.isEmpty() && errorRowCount == 0 && !rows.isEmpty();
            return new BookImportPreviewDto(
                    previewToken, valid, valid,
                    rows.size(), validRowCount, errorRowCount,
                    newTitlesCount, matchedExistingCount, totalCopiesToCreate,
                    fileErrors, rows);
        } catch (AppException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EXCEL_FILE", "Không thể đọc tệp Excel danh mục sách.");
        }
    }

    // --- 4.4 Overdue Loans Export ---

    public ResponseEntity<byte[]> exportOverdueLoans(UserPrincipal viewer) {
        requireLibrarianOrBgh(viewer);

        record OverdueRow(
                String cardType, String unitName, String cardNo, String userCode, String fullName,
                String bookTitle, String barcode, LocalDate borrowedDate, LocalDate dueDate, int lateDays, String status) {}

        List<OverdueRow> rows = jdbc.query("""
                SELECT c.card_type,
                       COALESCE(cls.class_name, dept.dept_name, '—') AS unit_name,
                       c.card_no,
                       COALESCE(st.student_code, u.code, '—') AS user_code,
                       u.full_name,
                       bt.title AS book_title,
                       bc.barcode,
                       (l.borrowed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS borrowed_date,
                       (l.due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS due_date,
                       GREATEST(l.late_days,
                                ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                                 - (l.due_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)) AS eff_late_days,
                       l.status
                FROM loans l
                JOIN library_cards c ON c.id = l.card_id
                JOIN users u ON u.id = c.user_id
                LEFT JOIN students st ON st.id = u.id
                LEFT JOIN LATERAL (
                    SELECT cl.name AS class_name
                    FROM enrollments e
                    JOIN classes cl ON cl.id = e.class_id
                    JOIN academic_years ay ON ay.id = e.academic_year_id
                    WHERE e.student_id = u.id
                    ORDER BY ay.is_current DESC, ay.start_date DESC LIMIT 1
                ) cls ON TRUE
                LEFT JOIN LATERAL (
                    SELECT d.name AS dept_name
                    FROM staff_profiles sp
                    JOIN departments d ON d.id = sp.department_id
                    WHERE sp.user_id = u.id
                    LIMIT 1
                ) dept ON TRUE
                JOIN book_copies bc ON bc.id = l.copy_id
                JOIN book_titles bt ON bt.id = bc.title_id
                WHERE l.status = 'OVERDUE'
                   OR (l.status = 'BORROWED' AND l.due_at < CURRENT_TIMESTAMP)
                ORDER BY eff_late_days DESC, l.due_at ASC, l.id ASC
                """, (rs, i) -> new OverdueRow(
                rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
                rs.getString(6), rs.getString(7),
                rs.getDate(8).toLocalDate(), rs.getDate(9).toLocalDate(),
                Math.max(1, rs.getInt(10)), rs.getString(11)));

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);
            Sheet sheet = wb.createSheet("Sach qua han");

            ExcelStyleKit.setText(sheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN — THƯ VIỆN", styles.schoolHeader());
            ExcelStyleKit.setText(sheet.createRow(1), 0, "DANH SÁCH BẠN ĐỌC MƯỢN SÁCH QUÁ HẠN CHƯA TRẢ", styles.titleHeader());
            ExcelStyleKit.setText(sheet.createRow(2), 0,
                    "Ngày kết xuất: " + LocalDate.now(PhysicalLibraryService.VN_ZONE) + " | Tổng số lượt quá hạn: " + rows.size(),
                    styles.metaText());

            String[] headers = {
                    "STT", "Đối tượng", "Lớp / Đơn vị", "Mã thẻ", "Mã HS / CB", "Họ và tên",
                    "Tên sách", "Mã vạch", "Ngày mượn", "Hạn trả", "Số ngày trễ", "Trạng thái"
            };
            Row h = sheet.createRow(4);
            h.setHeightInPoints(26f);
            for (int c = 0; c < headers.length; c++) {
                ExcelStyleKit.setText(h, c, headers[c], styles.tableHeader());
            }

            int rIdx = 5;
            int stt = 1;
            for (OverdueRow item : rows) {
                Row row = sheet.createRow(rIdx++);
                ExcelStyleKit.setInt(row, 0, stt++, styles.integerCell());
                ExcelStyleKit.setText(row, 1, formatCardType(item.cardType()), styles.centerText());
                ExcelStyleKit.setText(row, 2, item.unitName(), styles.centerText());
                ExcelStyleKit.setText(row, 3, item.cardNo(), styles.centerText());
                ExcelStyleKit.setText(row, 4, item.userCode(), styles.centerText());
                ExcelStyleKit.setText(row, 5, item.fullName(), styles.leftText());
                ExcelStyleKit.setText(row, 6, item.bookTitle(), styles.leftText());
                ExcelStyleKit.setText(row, 7, item.barcode(), styles.centerText());
                ExcelStyleKit.setText(row, 8, item.borrowedDate().toString(), styles.centerText());
                ExcelStyleKit.setText(row, 9, item.dueDate().toString(), styles.centerText());
                ExcelStyleKit.setInt(row, 10, item.lateDays(), styles.integerCell());
                ExcelStyleKit.setText(row, 11, "Quá hạn", styles.centerText());
            }

            int[] widths = {6, 13, 16, 16, 15, 26, 34, 16, 13, 13, 13, 13};
            for (int c = 0; c < widths.length; c++) {
                sheet.setColumnWidth(c, widths[c] * 256);
            }
            return ExcelStyleKit.toXlsxResponse(wb, "danh-sach-muon-qua-han");
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể xuất danh sách quá hạn.");
        }
    }

    // --- 4.5 Library Statistics Export (3 sheets) ---

    public ResponseEntity<byte[]> exportStatistics(UserPrincipal viewer) {
        requireLibrarianOrBgh(viewer);

        Map<String, Object> overview = jdbc.queryForMap("""
                SELECT (SELECT count(*) FROM book_titles WHERE deleted_at IS NULL) AS active_titles,
                       count(*) AS total_copies,
                       count(*) FILTER (WHERE status = 'AVAILABLE') AS st_available,
                       count(*) FILTER (WHERE status = 'BORROWED') AS st_borrowed,
                       count(*) FILTER (WHERE status = 'RESERVED') AS st_reserved,
                       count(*) FILTER (WHERE status = 'LOST') AS st_lost,
                       count(*) FILTER (WHERE status = 'RETIRED') AS st_retired,
                       count(*) FILTER (WHERE condition = 'NEW') AS cond_new,
                       count(*) FILTER (WHERE condition = 'GOOD') AS cond_good,
                       count(*) FILTER (WHERE condition = 'WORN') AS cond_worn,
                       count(*) FILTER (WHERE condition = 'DAMAGED') AS cond_damaged,
                       (SELECT count(*) FROM library_cards WHERE status = 'ACTIVE') AS cards_active,
                       (SELECT count(*) FROM library_cards WHERE status = 'LOCKED') AS cards_locked,
                       (SELECT count(*) FROM library_cards WHERE status = 'EXPIRED') AS cards_expired,
                       (SELECT count(*) FROM loans) AS total_physical_loans,
                       (SELECT count(*) FROM loans WHERE status = 'OVERDUE' OR (status = 'BORROWED' AND due_at < CURRENT_TIMESTAMP)) AS overdue_loans,
                       (SELECT count(*) FROM lib_books) AS digital_books,
                       (SELECT count(*) FROM lib_digital_loans) AS digital_loans
                FROM book_copies
                """);

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);

            // Sheet 1: Tong quan
            Sheet s1 = wb.createSheet("Tong quan");
            ExcelStyleKit.setText(s1.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN — THƯ VIỆN", styles.schoolHeader());
            ExcelStyleKit.setText(s1.createRow(1), 0, "BÁO CÁO THỐNG KÊ TỔNG QUAN THƯ VIỆN", styles.titleHeader());
            ExcelStyleKit.setText(s1.createRow(2), 0, "Ngày lập báo cáo: " + LocalDate.now(PhysicalLibraryService.VN_ZONE), styles.metaText());

            Row h1 = s1.createRow(4);
            h1.setHeightInPoints(25f);
            ExcelStyleKit.setText(h1, 0, "Nhóm chỉ tiêu", styles.tableHeader());
            ExcelStyleKit.setText(h1, 1, "Chỉ tiêu thống kê", styles.tableHeader());
            ExcelStyleKit.setText(h1, 2, "Số lượng", styles.tableHeader());

            Object[][] kpis = {
                    {"Kho sách giấy", "Tổng số đầu sách đang lưu hành", num(overview, "active_titles")},
                    {"Kho sách giấy", "Tổng số bản sách giấy", num(overview, "total_copies")},
                    {"Trạng thái bản sách", "Sẵn sàng cho mượn (AVAILABLE)", num(overview, "st_available")},
                    {"Trạng thái bản sách", "Đang được mượn (BORROWED)", num(overview, "st_borrowed")},
                    {"Trạng thái bản sách", "Đặt trước (RESERVED)", num(overview, "st_reserved")},
                    {"Trạng thái bản sách", "Báo mất (LOST)", num(overview, "st_lost")},
                    {"Trạng thái bản sách", "Thanh lý / Ngừng lưu hành (RETIRED)", num(overview, "st_retired")},
                    {"Tình trạng vật lý", "Sách mới (NEW)", num(overview, "cond_new")},
                    {"Tình trạng vật lý", "Tình trạng tốt (GOOD)", num(overview, "cond_good")},
                    {"Tình trạng vật lý", "Cũ / Sờn gáy (WORN)", num(overview, "cond_worn")},
                    {"Tình trạng vật lý", "Hư hỏng (DAMAGED)", num(overview, "cond_damaged")},
                    {"Bạn đọc & Lưu thông", "Thẻ thư viện đang hoạt động", num(overview, "cards_active")},
                    {"Bạn đọc & Lưu thông", "Thẻ thư viện đang khóa / hết hạn", num(overview, "cards_locked") + num(overview, "cards_expired")},
                    {"Bạn đọc & Lưu thông", "Tổng lượt mượn sách giấy", num(overview, "total_physical_loans")},
                    {"Bạn đọc & Lưu thông", "Lượt mượn đang quá hạn", num(overview, "overdue_loans")},
                    {"Thư viện số", "Tổng số tài nguyên / đầu sách số", num(overview, "digital_books")},
                    {"Thư viện số", "Tổng lượt mượn sách số", num(overview, "digital_loans")}
            };
            for (int i = 0; i < kpis.length; i++) {
                Row r = s1.createRow(5 + i);
                ExcelStyleKit.setText(r, 0, (String) kpis[i][0], styles.leftText());
                ExcelStyleKit.setText(r, 1, (String) kpis[i][1], styles.leftText());
                ExcelStyleKit.setInt(r, 2, (Integer) kpis[i][2], styles.integerCell());
            }
            s1.setColumnWidth(0, 24 * 256);
            s1.setColumnWidth(1, 42 * 256);
            s1.setColumnWidth(2, 16 * 256);

            // Sheet 2: Muon theo thang va lop
            Sheet s2 = wb.createSheet("Muon theo thang va lop");
            ExcelStyleKit.setText(s2.createRow(0), 0, "THỐNG KÊ LƯỢT MƯỢN SÁCH GIẤY THEO THÁNG VÀ THEO LỚP", styles.titleHeader());
            ExcelStyleKit.setText(s2.createRow(2), 0, "I. LƯỢT MƯỢN THEO THÁNG", styles.metaText());

            Row hm = s2.createRow(3);
            hm.setHeightInPoints(24f);
            ExcelStyleKit.setText(hm, 0, "Tháng (YYYY-MM)", styles.tableHeader());
            ExcelStyleKit.setText(hm, 1, "Tổng lượt mượn", styles.tableHeader());
            ExcelStyleKit.setText(hm, 2, "Đã hoàn trả", styles.tableHeader());
            ExcelStyleKit.setText(hm, 3, "Đang mượn", styles.tableHeader());
            ExcelStyleKit.setText(hm, 4, "Quá hạn / Mất", styles.tableHeader());

            List<Map<String, Object>> byMonth = jdbc.queryForList("""
                    SELECT to_char(borrowed_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS ym,
                           count(*) AS total_cnt,
                           count(*) FILTER (WHERE status = 'RETURNED') AS returned_cnt,
                           count(*) FILTER (WHERE status = 'BORROWED' AND due_at >= CURRENT_TIMESTAMP) AS active_cnt,
                           count(*) FILTER (WHERE status IN ('OVERDUE', 'LOST') OR (status = 'BORROWED' AND due_at < CURRENT_TIMESTAMP)) AS overdue_cnt
                    FROM loans
                    GROUP BY ym
                    ORDER BY ym DESC
                    """);
            int r2 = 4;
            for (Map<String, Object> m : byMonth) {
                Row row = s2.createRow(r2++);
                ExcelStyleKit.setText(row, 0, String.valueOf(m.get("ym")), styles.centerText());
                ExcelStyleKit.setInt(row, 1, num(m, "total_cnt"), styles.integerCell());
                ExcelStyleKit.setInt(row, 2, num(m, "returned_cnt"), styles.integerCell());
                ExcelStyleKit.setInt(row, 3, num(m, "active_cnt"), styles.integerCell());
                ExcelStyleKit.setInt(row, 4, num(m, "overdue_cnt"), styles.integerCell());
            }

            r2 += 2;
            ExcelStyleKit.setText(s2.createRow(r2++), 0, "II. LƯỢT MƯỢN THEO LỚP HỌC (NĂM HỌC HIỆN HÀNH)", styles.metaText());
            Row hc = s2.createRow(r2++);
            hc.setHeightInPoints(24f);
            ExcelStyleKit.setText(hc, 0, "STT", styles.tableHeader());
            ExcelStyleKit.setText(hc, 1, "Lớp", styles.tableHeader());
            ExcelStyleKit.setText(hc, 2, "Khối", styles.tableHeader());
            ExcelStyleKit.setText(hc, 3, "Số bạn đọc mượn", styles.tableHeader());
            ExcelStyleKit.setText(hc, 4, "Tổng lượt mượn", styles.tableHeader());

            List<Map<String, Object>> byClass = jdbc.queryForList("""
                    SELECT cl.name AS class_name,
                           cl.grade_level,
                           count(DISTINCT lc.user_id) AS readers_cnt,
                           count(l.id) AS loans_cnt
                    FROM classes cl
                    JOIN academic_years ay ON ay.id = cl.academic_year_id AND ay.is_current = TRUE
                    LEFT JOIN enrollments e ON e.class_id = cl.id
                    LEFT JOIN library_cards lc ON lc.user_id = e.student_id
                    LEFT JOIN loans l ON l.card_id = lc.id
                    GROUP BY cl.id, cl.name, cl.grade_level
                    ORDER BY cl.grade_level ASC, cl.name ASC
                    """);
            int stt2 = 1;
            for (Map<String, Object> c : byClass) {
                Row row = s2.createRow(r2++);
                ExcelStyleKit.setInt(row, 0, stt2++, styles.integerCell());
                ExcelStyleKit.setText(row, 1, String.valueOf(c.get("class_name")), styles.centerText());
                ExcelStyleKit.setInt(row, 2, num(c, "grade_level"), styles.integerCell());
                ExcelStyleKit.setInt(row, 3, num(c, "readers_cnt"), styles.integerCell());
                ExcelStyleKit.setInt(row, 4, num(c, "loans_cnt"), styles.integerCell());
            }
            for (int i = 0; i < 5; i++) {
                s2.setColumnWidth(i, 19 * 256);
            }

            // Sheet 3: Sach muon nhieu nhat
            Sheet s3 = wb.createSheet("Sach muon nhieu nhat");
            ExcelStyleKit.setText(s3.createRow(0), 0, "TOP 20 ĐẦU SÁCH GIẤY ĐƯỢC MƯỢN NHIỀU NHẤT", styles.titleHeader());
            Row h3 = s3.createRow(2);
            h3.setHeightInPoints(25f);
            String[] topHeaders = {
                    "STT", "ISBN", "Tên sách", "Tác giả", "Thể loại", "Tổng số bản", "Số bản sẵn sàng", "Tổng lượt mượn"
            };
            for (int c = 0; c < topHeaders.length; c++) {
                ExcelStyleKit.setText(h3, c, topHeaders[c], styles.tableHeader());
            }

            List<Map<String, Object>> topBooks = jdbc.queryForList("""
                    SELECT bt.isbn,
                           bt.title,
                           bt.authors,
                           bt.category,
                           count(DISTINCT bc.id) AS total_copies,
                           count(DISTINCT bc.id) FILTER (WHERE bc.status = 'AVAILABLE') AS avail_copies,
                           count(l.id) AS loan_cnt
                    FROM book_titles bt
                    LEFT JOIN book_copies bc ON bc.title_id = bt.id
                    LEFT JOIN loans l ON l.copy_id = bc.id
                    WHERE bt.deleted_at IS NULL
                    GROUP BY bt.id, bt.isbn, bt.title, bt.authors, bt.category
                    ORDER BY loan_cnt DESC, bt.id ASC
                    LIMIT 20
                    """);
            int r3 = 3;
            int stt3 = 1;
            for (Map<String, Object> b : topBooks) {
                Row row = s3.createRow(r3++);
                String catCode = String.valueOf(b.get("category"));
                ExcelStyleKit.setInt(row, 0, stt3++, styles.integerCell());
                ExcelStyleKit.setText(row, 1, b.get("isbn") == null ? "" : String.valueOf(b.get("isbn")), styles.centerText());
                ExcelStyleKit.setText(row, 2, String.valueOf(b.get("title")), styles.leftText());
                ExcelStyleKit.setText(row, 3, b.get("authors") == null ? "" : String.valueOf(b.get("authors")), styles.leftText());
                ExcelStyleKit.setText(row, 4, CATEGORY_LABELS.getOrDefault(catCode, catCode), styles.centerText());
                ExcelStyleKit.setInt(row, 5, num(b, "total_copies"), styles.integerCell());
                ExcelStyleKit.setInt(row, 6, num(b, "avail_copies"), styles.integerCell());
                ExcelStyleKit.setInt(row, 7, num(b, "loan_cnt"), styles.integerCell());
            }
            int[] w3 = {6, 18, 38, 24, 18, 14, 16, 15};
            for (int c = 0; c < w3.length; c++) {
                s3.setColumnWidth(c, w3[c] * 256);
            }

            return ExcelStyleKit.toXlsxResponse(wb, "thong-ke-thu-vien");
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể xuất thống kê thư viện.");
        }
    }

    // --- Helpers ---

    private Map<String, String> loadSubjectLookup() {
        Map<String, String> map = new HashMap<>();
        jdbc.query("SELECT id, name FROM subjects", rs -> {
            String id = rs.getString(1);
            String name = rs.getString(2);
            map.put(normCol(id), id);
            if (name != null) {
                map.put(normCol(name), id);
            }
        });
        return map;
    }

    private static int findBookHeaderRow(Sheet sheet, FormulaEvaluator evaluator) {
        int limit = Math.min(sheet.getLastRowNum(), 20);
        for (int r = 0; r <= limit; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c < Math.min(row.getLastCellNum(), 20); c++) {
                String norm = normCol(ExcelStyleKit.readCellString(row.getCell(c), evaluator));
                if ("TEN SACH (*)".equals(norm) || "TEN SACH".equals(norm)) {
                    return r;
                }
            }
        }
        return -1;
    }

    private static String normCol(String raw) {
        if (raw == null) return "";
        String noAccent = java.text.Normalizer.normalize(
                        raw.replace('đ', 'd').replace('Đ', 'D'),
                        java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
        return noAccent.trim().toUpperCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    private static Integer findCol(Map<String, Integer> colMap, String... candidates) {
        for (String c : candidates) {
            Integer idx = colMap.get(c);
            if (idx != null) return idx;
        }
        return null;
    }

    private static String readCol(Row row, Integer col, FormulaEvaluator evaluator) {
        if (col == null || row == null) return "";
        return ExcelStyleKit.readCellString(row.getCell(col), evaluator).trim();
    }

    private static String parseCategory(String raw) {
        String n = normCol(raw).replace(' ', '_');
        return switch (n) {
            case "SGK", "SACH_GIAO_KHOA" -> "SGK";
            case "THAM_KHAO", "SACH_THAM_KHAO", "STK" -> "THAM_KHAO";
            case "VAN_HOC" -> "VAN_HOC";
            case "KHOA_HOC" -> "KHOA_HOC";
            case "KY_NANG", "KY_NANG_SONG" -> "KY_NANG";
            default -> null;
        };
    }

    private static String parseSource(String raw) {
        if (raw == null || raw.isBlank()) return "MUA";
        String n = normCol(raw).replace(' ', '_');
        return switch (n) {
            case "MUA", "MUA_MOI" -> "MUA";
            case "TANG", "TANG_BIEU", "QUYEN_GOP" -> "TANG";
            case "KHAC" -> "KHAC";
            default -> VALID_SOURCES.contains(n) ? n : null;
        };
    }

    private static String normalizeIsbnKey(String isbn) {
        if (isbn == null || isbn.isBlank()) return "";
        return isbn.replaceAll("[^0-9Xx]", "").toUpperCase(Locale.ROOT);
    }

    private static String normalizeTitleAuthorKey(String title, String authors) {
        if (title == null || title.isBlank()) return "";
        String t = title.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        String a = authors == null ? "" : authors.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        return t + "||" + a;
    }

    private static String formatCardType(String ct) {
        if (ct == null) return "Bạn đọc";
        return switch (ct) {
            case "STUDENT" -> "Học sinh";
            case "TEACHER" -> "Giáo viên";
            case "STAFF" -> "Nhân viên";
            default -> ct;
        };
    }

    private static int num(Map<String, Object> m, String key) {
        Object v = m.get(key);
        return v instanceof Number n ? n.intValue() : 0;
    }
}
