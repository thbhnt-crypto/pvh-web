package vn.edu.thptphanvanhon.backend.modules.admission;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.util.HtmlUtils;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;

import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionDtos.*;

final class AdmissionWorkbook implements AdmissionSource {
    private static final List<String> COLUMNS = List.of("Mã hồ sơ", "SBD", "Họ tên", "Ngày sinh", "Giới tính",
            "Dân tộc", "Trường THCS", "Toán", "Văn", "Ngoại ngữ", "Tổng điểm", "Nguyện vọng", "SĐT PH",
            "Email PH", "Mã định danh");
    static final int LIMIT = 10_000;
    private final byte[] bytes;

    AdmissionWorkbook(byte[] bytes) {
        this.bytes = bytes;
    }

    @Override
    public List<AdmissionSource.Row> read(int intakeYear) {
        try (var workbook = ExcelStyleKit.openXlsx(bytes)) {
            if (workbook.getNumberOfSheets() == 0) {
                throw failure("INVALID_EXCEL_FILE", "Tệp không có bảng dữ liệu.");
            }
            var sheet = workbook.getSheetAt(0);
            if (sheet.getLastRowNum() > LIMIT) {
                throw failure("INVALID_EXCEL_FILE", "Tệp vượt giới hạn 10.000 dòng dữ liệu.");
            }
            var header = sheet.getRow(0);
            var index = new HashMap<String, Integer>();
            if (header != null) {
                for (Cell cell : header) {
                    if (cell.getCellType() == CellType.STRING) {
                        index.putIfAbsent(cell.getStringCellValue().strip().toLowerCase(Locale.ROOT),
                                cell.getColumnIndex());
                    }
                }
            }
            List<String> required = COLUMNS.subList(0, 14).stream()
                    .filter(name -> !index.containsKey(name.toLowerCase(Locale.ROOT))).toList();
            if (!required.isEmpty()) {
                throw failure("MISSING_REQUIRED_COLUMNS", "Thiếu cột: " + String.join(", ", required));
            }
            var results = new ArrayList<AdmissionSource.Row>();
            for (int i = 1; i <= sheet.getLastRowNum(); i++) {
                var row = sheet.getRow(i);
                if (row == null) continue;
                var values = new String[COLUMNS.size()];
                var errors = new ArrayList<String>();
                LocalDate date = null;
                for (int c = 0; c < COLUMNS.size(); c++) {
                    var col = index.get(COLUMNS.get(c).toLowerCase(Locale.ROOT));
                    var cell = col == null ? null : row.getCell(col);
                    if (cell == null) continue;
                    if (cell.getCellType() == CellType.FORMULA || cell.getCellType() == CellType.ERROR) {
                        errors.add(COLUMNS.get(c) + ": chỉ nhận dữ liệu trực tiếp.");
                    } else if (c == 3 && cell.getCellType() == CellType.NUMERIC && DateUtil.isCellDateFormatted(cell)) {
                        date = cell.getLocalDateTimeCellValue().toLocalDate();
                    } else {
                        values[c] = clean(ExcelStyleKit.readCellString(cell, null));
                    }
                }
                if (date == null && errors.isEmpty() && java.util.Arrays.stream(values).allMatch(java.util.Objects::isNull)) continue;
                if (date == null && values[3] != null) {
                    try {
                        date = values[3].contains("/")
                                ? LocalDate.parse(values[3], DateTimeFormatter.ofPattern("dd/MM/uuuu")
                                        .withResolverStyle(ResolverStyle.STRICT))
                                : LocalDate.parse(values[3]);
                    } catch (RuntimeException invalid) {
                        errors.add("Ngày sinh không hợp lệ.");
                    }
                }
                Applicant applicant = new Applicant(values[0], values[1], values[2], date, values[4], values[5],
                        values[6], decimal(values[7], "Toán", errors), decimal(values[8], "Văn", errors),
                        decimal(values[9], "Ngoại ngữ", errors), decimal(values[10], "Tổng điểm", errors),
                        preference(values[11], errors), values[12], values[13], values[14]);
                results.add(new AdmissionSource.Row(i + 1, applicant, List.copyOf(errors)));
            }
            return results;
        } catch (IOException ex) {
            throw failure("INVALID_EXCEL_FILE", "Không đọc được tệp tuyển sinh.");
        }
    }

    private static BigDecimal decimal(String value, String label, List<String> errors) {
        if (value == null) return null;
        try {
            return new BigDecimal(value.replace(',', '.'));
        } catch (NumberFormatException ex) {
            errors.add(label + ": cần là số.");
            return null;
        }
    }

    private static Integer preference(String value, List<String> errors) {
        if (value == null) return null;
        try {
            return new BigDecimal(value).intValueExact();
        } catch (ArithmeticException | NumberFormatException ex) {
            errors.add("Nguyện vọng cần là số nguyên.");
            return null;
        }
    }

    static ResponseEntity<byte[]> template(List<Applicant> sample) {
        try (var workbook = new XSSFWorkbook()) {
            var sheet = workbook.createSheet("Tuyen sinh lop 10");
            var styles = ExcelStyleKit.createStyles(workbook);
            var header = sheet.createRow(0);
            for (int i = 0; i < COLUMNS.size(); i++) {
                ExcelStyleKit.setText(header, i, COLUMNS.get(i), styles.tableHeader());
                sheet.setColumnWidth(i, (i == 2 || i == 6 || i == 13 ? 32 : 17) * 256);
            }
            sheet.createFreezePane(0, 1);
            int index = 1;
            for (var a : sample) {
                var row = sheet.createRow(index++);
                String[] cells = {a.applicationCode(), a.examNumber(), a.fullName(), a.birthDate().toString(),
                        a.gender(), a.ethnicity(), a.middleSchool(), a.mathScore().toPlainString(),
                        a.literatureScore().toPlainString(), a.languageScore().toPlainString(),
                        a.totalScore().toPlainString(), a.winningPreference().toString(), a.guardianPhone(),
                        a.guardianEmail(), a.identityNumber()};
                for (int col = 0; col < cells.length; col++) {
                    if (cells[col] != null) row.createCell(col).setCellValue(cells[col]);
                }
            }
            return ExcelStyleKit.toXlsxResponse(workbook, "mau-tuyen-sinh-lop-10");
        } catch (IOException ex) {
            throw new IllegalStateException("Không tạo được tệp tuyển sinh.", ex);
        }
    }

    static ResponseEntity<byte[]> export(List<PublishedClass> classes) {
        try (var workbook = new XSSFWorkbook()) {
            for (var cls : classes) {
                var sheet = workbook.createSheet(ExcelStyleKit.safeSheetName(workbook, cls.className()));
                var header = sheet.createRow(0);
                header.createCell(0).setCellValue("Mã HS");
                header.createCell(1).setCellValue("Họ và tên");
                header.createCell(2).setCellValue("Lớp");
                int number = 1;
                for (var student : cls.students()) {
                    var row = sheet.createRow(number++);
                    row.createCell(0).setCellValue(student.studentCode());
                    row.createCell(1).setCellValue(student.fullName());
                    row.createCell(2).setCellValue(cls.className());
                }
                sheet.setColumnWidth(0, 20 * 256);
                sheet.setColumnWidth(1, 36 * 256);
                sheet.createFreezePane(0, 1);
            }
            return ExcelStyleKit.toXlsxResponse(workbook, "danh-sach-lop-10");
        } catch (IOException ex) {
            throw new IllegalStateException("Không xuất được danh sách lớp.", ex);
        }
    }

    static String printable(List<PublishedClass> classes, boolean cards) {
        var html = new StringBuilder("<!doctype html><html lang=\"vi\"><meta charset=\"utf-8\">")
                .append("<title>Danh sách tuyển sinh lớp 10</title><style>")
                .append("body{font:16px sans-serif}table{border-collapse:collapse}td,th,article{border:1px solid #888;padding:10px}")
                .append("article{display:inline-block;margin:6px;min-width:180px;break-inside:avoid}h2{break-after:avoid}</style>");
        for (var cls : classes) {
            if (!cards) html.append("<h2>").append(escape(cls.className())).append("</h2>")
                    .append("<table><tr><th>Mã HS</th><th>Họ và tên</th><th>Lớp</th></tr>");
            for (var s : cls.students()) {
                html.append(cards ? "<article>" : "<tr><td>").append(escape(s.studentCode()))
                        .append(cards ? "<br>" : "</td><td>").append(escape(s.fullName()))
                        .append(cards ? "<br>" : "</td><td>").append(escape(cls.className()))
                        .append(cards ? "</article>" : "</td></tr>");
            }
            if (!cards) html.append("</table>");
        }
        return html.append("</html>").toString();
    }

    private static String escape(String text) { return HtmlUtils.htmlEscape(text); }

    static String clean(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static AppException failure(String code, String message) {
        return new AppException(HttpStatus.BAD_REQUEST, code, message);
    }
}
