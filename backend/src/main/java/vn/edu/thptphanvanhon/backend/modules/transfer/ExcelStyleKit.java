package vn.edu.thptphanvanhon.backend.modules.transfer;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.error.AppException;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Locale;

public final class ExcelStyleKit {
    public static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final MediaType XLSX_MEDIA_TYPE = MediaType.parseMediaType(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    private static final DateTimeFormatter FILE_DATE_FMT = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final long MAX_EXCEL_BYTES = 5L * 1024 * 1024;

    private ExcelStyleKit() {}

    public record Styles(
            CellStyle schoolHeader,
            CellStyle titleHeader,
            CellStyle metaText,
            CellStyle noteItalic,
            CellStyle tableHeader,
            CellStyle centerText,
            CellStyle leftText,
            CellStyle wrapGrid,
            CellStyle numberOneDec,
            CellStyle integerCell) {}

    public static Styles createStyles(Workbook wb) {
        Font schoolFont = wb.createFont();
        schoolFont.setFontName("Times New Roman");
        schoolFont.setFontHeightInPoints((short) 12);
        schoolFont.setBold(true);

        Font titleFont = wb.createFont();
        titleFont.setFontName("Times New Roman");
        titleFont.setFontHeightInPoints((short) 14);
        titleFont.setBold(true);

        Font metaFont = wb.createFont();
        metaFont.setFontName("Times New Roman");
        metaFont.setFontHeightInPoints((short) 11);
        metaFont.setBold(true);

        Font noteFont = wb.createFont();
        noteFont.setFontName("Times New Roman");
        noteFont.setFontHeightInPoints((short) 10);
        noteFont.setItalic(true);

        Font headerFont = wb.createFont();
        headerFont.setFontName("Times New Roman");
        headerFont.setFontHeightInPoints((short) 11);
        headerFont.setBold(true);
        headerFont.setColor(IndexedColors.WHITE.getIndex());

        Font bodyFont = wb.createFont();
        bodyFont.setFontName("Times New Roman");
        bodyFont.setFontHeightInPoints((short) 11);

        CellStyle schoolHeader = wb.createCellStyle();
        schoolHeader.setFont(schoolFont);

        CellStyle titleHeader = wb.createCellStyle();
        titleHeader.setFont(titleFont);

        CellStyle metaText = wb.createCellStyle();
        metaText.setFont(metaFont);

        CellStyle noteItalic = wb.createCellStyle();
        noteItalic.setFont(noteFont);

        CellStyle tableHeader = wb.createCellStyle();
        tableHeader.setFont(headerFont);
        tableHeader.setFillForegroundColor(IndexedColors.DARK_BLUE.getIndex());
        tableHeader.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        tableHeader.setAlignment(HorizontalAlignment.CENTER);
        tableHeader.setVerticalAlignment(VerticalAlignment.CENTER);
        tableHeader.setWrapText(true);
        applyThinBorders(tableHeader);

        CellStyle centerText = wb.createCellStyle();
        centerText.setFont(bodyFont);
        centerText.setAlignment(HorizontalAlignment.CENTER);
        centerText.setVerticalAlignment(VerticalAlignment.CENTER);
        applyThinBorders(centerText);

        CellStyle leftText = wb.createCellStyle();
        leftText.setFont(bodyFont);
        leftText.setAlignment(HorizontalAlignment.LEFT);
        leftText.setVerticalAlignment(VerticalAlignment.CENTER);
        applyThinBorders(leftText);

        CellStyle wrapGrid = wb.createCellStyle();
        wrapGrid.setFont(bodyFont);
        wrapGrid.setAlignment(HorizontalAlignment.CENTER);
        wrapGrid.setVerticalAlignment(VerticalAlignment.CENTER);
        wrapGrid.setWrapText(true);
        applyThinBorders(wrapGrid);

        DataFormat df = wb.createDataFormat();
        CellStyle numberOneDec = wb.createCellStyle();
        numberOneDec.setFont(bodyFont);
        numberOneDec.setAlignment(HorizontalAlignment.CENTER);
        numberOneDec.setVerticalAlignment(VerticalAlignment.CENTER);
        numberOneDec.setDataFormat(df.getFormat("0.0"));
        applyThinBorders(numberOneDec);

        CellStyle integerCell = wb.createCellStyle();
        integerCell.setFont(bodyFont);
        integerCell.setAlignment(HorizontalAlignment.CENTER);
        integerCell.setVerticalAlignment(VerticalAlignment.CENTER);
        integerCell.setDataFormat(df.getFormat("0"));
        applyThinBorders(integerCell);

        return new Styles(
                schoolHeader, titleHeader, metaText, noteItalic,
                tableHeader, centerText, leftText, wrapGrid, numberOneDec, integerCell);
    }

    public static void applyThinBorders(CellStyle style) {
        style.setBorderTop(BorderStyle.THIN);
        style.setBorderBottom(BorderStyle.THIN);
        style.setBorderLeft(BorderStyle.THIN);
        style.setBorderRight(BorderStyle.THIN);
    }

    public static void setText(Row row, int col, String value, CellStyle style) {
        Cell cell = row.createCell(col, CellType.STRING);
        cell.setCellValue(value == null ? "" : value);
        if (style != null) {
            cell.setCellStyle(style);
        }
    }

    public static void setInt(Row row, int col, Integer value, CellStyle style) {
        Cell cell = row.createCell(col);
        if (value != null) {
            cell.setCellValue(value);
        } else {
            cell.setBlank();
        }
        if (style != null) {
            cell.setCellStyle(style);
        }
    }

    public static void setDecimal(Row row, int col, BigDecimal value, CellStyle style) {
        Cell cell = row.createCell(col);
        if (value != null) {
            cell.setCellValue(value.doubleValue());
        } else {
            cell.setBlank();
        }
        if (style != null) {
            cell.setCellStyle(style);
        }
    }

    public static byte[] readUploadedBytes(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EXCEL_FILE",
                    "Vui lòng chọn tệp Excel (.xlsx) hợp lệ để tải lên.");
        }
        if (file.getSize() > MAX_EXCEL_BYTES) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EXCEL_FILE",
                    "Tệp Excel vượt quá dung lượng cho phép (tối đa 5 MB).");
        }
        try {
            byte[] bytes = file.getBytes();
            if (bytes.length < 4 || bytes[0] != 'P' || bytes[1] != 'K') {
                throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EXCEL_FILE",
                        "Tệp tải lên không đúng định dạng Excel OOXML (.xlsx).");
            }
            return bytes;
        } catch (IOException ex) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EXCEL_FILE",
                    "Không thể đọc nội dung tệp Excel đã tải lên.");
        }
    }

    public static XSSFWorkbook openXlsx(byte[] bytes) {
        try {
            return new XSSFWorkbook(new ByteArrayInputStream(bytes));
        } catch (Exception ex) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EXCEL_FILE",
                    "Tệp Excel (.xlsx) bị hỏng hoặc sai định dạng OOXML.");
        }
    }

    public static String sha256Hex(String contextPrefix, byte[] fileBytes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            md.update(contextPrefix.getBytes(StandardCharsets.UTF_8));
            md.update(fileBytes);
            return HexFormat.of().formatHex(md.digest());
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    public static void verifyPreviewToken(String expectedToken, String providedToken) {
        if (providedToken == null || providedToken.isBlank()
                || !expectedToken.equalsIgnoreCase(providedToken.trim())) {
            throw new AppException(HttpStatus.BAD_REQUEST, "PREVIEW_MISMATCH",
                    "Mã xác nhận xem trước (previewToken) không khớp với tệp Excel hiện tại. Vui lòng xem trước lại tệp trước khi xác nhận nhập.");
        }
    }

    public static String readCellString(Cell cell, FormulaEvaluator evaluator) {
        if (cell == null) {
            return "";
        }
        CellType type = cell.getCellType();
        if (type == CellType.FORMULA && evaluator != null) {
            try {
                CellValue evaluated = evaluator.evaluate(cell);
                if (evaluated == null) {
                    return "";
                }
                return switch (evaluated.getCellType()) {
                    case STRING -> evaluated.getStringValue() == null ? "" : evaluated.getStringValue().trim();
                    case NUMERIC -> formatNumericClean(evaluated.getNumberValue());
                    case BOOLEAN -> Boolean.toString(evaluated.getBooleanValue());
                    default -> "";
                };
            } catch (Exception ex) {
                return "";
            }
        }
        return switch (type) {
            case STRING -> cell.getStringCellValue() == null ? "" : cell.getStringCellValue().trim();
            case NUMERIC -> DateUtil.isCellDateFormatted(cell)
                    ? cell.getLocalDateTimeCellValue().toLocalDate().toString()
                    : formatNumericClean(cell.getNumericCellValue());
            case BOOLEAN -> Boolean.toString(cell.getBooleanCellValue());
            default -> "";
        };
    }

    private static String formatNumericClean(double d) {
        if (Double.isNaN(d) || Double.isInfinite(d)) {
            return "";
        }
        BigDecimal bd = BigDecimal.valueOf(d).setScale(6, RoundingMode.HALF_UP).stripTrailingZeros();
        return bd.toPlainString();
    }

    public static boolean isRowBlank(Row row, int maxColInclusive, FormulaEvaluator evaluator) {
        if (row == null) {
            return true;
        }
        for (int c = 0; c <= maxColInclusive; c++) {
            if (!readCellString(row.getCell(c), evaluator).isEmpty()) {
                return false;
            }
        }
        return true;
    }

    public static String slugifyAscii(String raw) {
        if (raw == null || raw.isBlank()) {
            return "xuat";
        }
        String replaced = raw.replace('đ', 'd').replace('Đ', 'D');
        String normalized = Normalizer.normalize(replaced, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
        String slug = normalized.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        return slug.isEmpty() ? "xuat" : slug;
    }

    public static String safeSheetName(Workbook wb, String raw) {
        String cleaned = (raw == null ? "Sheet" : raw)
                .replaceAll("[\\\\/?*\\[\\]:]", "-")
                .trim();
        if (cleaned.isEmpty()) {
            cleaned = "Sheet";
        }
        String base = cleaned.length() <= 31 ? cleaned : cleaned.substring(0, 31).trim();
        String candidate = base;
        int suffix = 2;
        while (wb.getSheet(candidate) != null) {
            String tail = " (" + suffix + ")";
            int maxBase = Math.max(1, 31 - tail.length());
            candidate = (base.length() <= maxBase ? base : base.substring(0, maxBase).trim()) + tail;
            suffix++;
        }
        return candidate;
    }

    public static ResponseEntity<byte[]> toXlsxResponse(Workbook wb, String basePrefixWithoutDate) {
        String datePart = LocalDate.now(VN_ZONE).format(FILE_DATE_FMT);
        String filename = slugifyAscii(basePrefixWithoutDate) + "-" + datePart + ".xlsx";
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            wb.write(out);
            byte[] data = out.toByteArray();
            return ResponseEntity.ok()
                    .contentType(XLSX_MEDIA_TYPE)
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                    .header(HttpHeaders.CACHE_CONTROL, "no-store")
                    .contentLength(data.length)
                    .body(data);
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED",
                    "Không thể xuất tệp Excel.");
        }
    }
}
