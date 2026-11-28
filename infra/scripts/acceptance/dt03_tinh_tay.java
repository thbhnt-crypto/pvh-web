import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFFormulaEvaluator;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.FileOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.*;
import java.util.*;

/**
 * DT-03 — Sinh bảng tính đối chiếu công thức TT22/2021/TT-BGDĐT trên 5 học sinh thật
 * từ cơ sở dữ liệu chính (chỉ đọc READ ONLY) ra tệp Excel có công thức động:
 *   docs/acceptance/2026-11-28/DT-03-TINH-TAY-5-HS.xlsx
 *
 * Cách chạy từ thư mục backend:
 *   java -cp "target/classes;..." infra/scripts/acceptance/dt03_tinh_tay.java [outputPath]
 */
public class dt03_tinh_tay {

    record SampleSpec(long studentId, long academicYearId, String shortTag, String purposeDescription) {}

    record SubjectInfo(String id, String name, String mode, boolean compulsory) {}

    record CellAttempt(Double value, String commentValue, String absenceType) {}

    record TermSubjectData(
            List<CellAttempt> tx,
            CellAttempt gk1, CellAttempt gk2,
            CellAttempt ck1, CellAttempt ck2,
            Double storedAvg, String storedComment) {}

    record StudentFullData(
            SampleSpec spec,
            String studentCode,
            String fullName,
            String className,
            String yearName,
            long hk1Id,
            long hk2Id,
            List<SubjectInfo> subjects, // SCORE first, COMMENT after
            Map<String, TermSubjectData> hk1BySubj,
            Map<String, TermSubjectData> hk2BySubj,
            Map<String, Double> yearAvgBySubj,
            Map<String, String> yearCommentBySubj,
            String hk1Learning, String hk1Conduct, String hk1Title,
            String hk2Learning, String hk2Conduct, String hk2Title,
            String yearLearning, String yearConduct, String yearTitle,
            String promotionStatus, int yearTotalAbsences) {}

    public static void main(String[] args) throws Exception {
        String jdbcUrl = System.getenv().getOrDefault(
                "DT03_JDBC_URL", "jdbc:postgresql://127.0.0.1:55432/thptphanvanhon_demo");
        String dbUser = System.getenv().getOrDefault("DT03_DB_USER", "postgres");
        String dbPass = System.getenv().getOrDefault("DT03_DB_PASS", "postgres");
        Path outPath = args.length > 0
                ? Path.of(args[0])
                : Path.of("D:\\Đồ án chuyên ngành\\pvh-web\\docs\\acceptance\\2026-11-28\\DT-03-TINH-TAY-5-HS.xlsx");

        Files.createDirectories(outPath.getParent());

        List<SampleSpec> specs = List.of(
                new SampleSpec(7406L, 3L, "1-ThiBuGK",
                        "(1) Có thi bù Giữa kỳ: Vắng có phép GK (L1) môn Toán HK2, dự thi bù GK (L2) đạt 7.7"),
                new SampleSpec(7411L, 3L, "2-VangKPCK",
                        "(2) Vắng không phép Cuối kỳ không bù: Vắng không phép CK (L1) môn Tin học HK2 -> tính 0.0 điểm"),
                new SampleSpec(7427L, 3L, "3-MonNXChuaDat",
                        "(3) Có môn nhận xét Chưa đạt: Môn GD địa phương HK2 & Cả năm xếp Chưa đạt (tối đa 1 môn CĐ vẫn đạt mức Đạt)"),
                new SampleSpec(7434L, 3L, "4-Dieu9Khoan3",
                        "(4) Điều chỉnh mức theo Điều 9 khoản 3: 9 môn tính điểm đạt chuẩn Tốt (8 môn >= 8.0, thấp nhất 7.9), tụt 2 bậc xuống Đạt do duy nhất 1 môn nhận xét CĐ -> nâng lên mức Khá"),
                new SampleSpec(7452L, 3L, "5-HSXuatSac",
                        "(5) Học sinh Xuất sắc: Học tập Tốt, Rèn luyện Tốt và có từ 6 môn tính điểm cả năm đạt >= 9.0")
        );

        List<StudentFullData> students = new ArrayList<>();
        try (Connection conn = DriverManager.getConnection(jdbcUrl, dbUser, dbPass)) {
            conn.setReadOnly(true);
            conn.setAutoCommit(false);
            for (SampleSpec spec : specs) {
                students.add(loadStudentData(conn, spec));
            }
            conn.rollback();
        }

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            WbStyles styles = createStyles(wb);
            buildRulesSheet(wb, styles);

            List<String> sheetNames = new ArrayList<>();
            List<Integer> subjectCounts = new ArrayList<>();
            for (StudentFullData st : students) {
                String sheetName = st.spec().shortTag() + "-" + st.studentCode();
                if (sheetName.length() > 31) {
                    sheetName = sheetName.substring(0, 31);
                }
                sheetNames.add(sheetName);
                subjectCounts.add(st.subjects().size());
                buildStudentSheet(wb, styles, sheetName, st);
            }

            buildSummarySheet(wb, styles, students, sheetNames, subjectCounts);

            // Đặt sheet "Tổng hợp" hoặc "Quy tắc" mở tiện lợi và tính sẵn toàn bộ công thức bằng POI FormulaEvaluator
            XSSFFormulaEvaluator evaluator = wb.getCreationHelper().createFormulaEvaluator();
            evaluator.evaluateAll();

            // Kiểm chứng tự động 100% các ô "Khớp?" không có lỗi công thức và không có ô "LỆCH"
            int totalChecked = 0;
            int totalMatched = 0;
            int totalMismatched = 0;
            for (int idx = 0; idx < sheetNames.size(); idx++) {
                Sheet sh = wb.getSheet(sheetNames.get(idx));
                for (Row r : sh) {
                    for (Cell c : r) {
                        if (c.getCellType() == CellType.FORMULA) {
                            CellValue cv = evaluator.evaluate(c);
                            if (cv.getCellType() == CellType.ERROR) {
                                throw new IllegalStateException("Formula error at " + sh.getSheetName()
                                        + "!R" + (r.getRowNum() + 1) + "C" + (c.getColumnIndex() + 1)
                                        + ": " + c.getCellFormula());
                            }
                            if (cv.getCellType() == CellType.STRING) {
                                String s = cv.getStringValue();
                                if ("KHỚP".equals(s)) {
                                    totalChecked++;
                                    totalMatched++;
                                } else if ("LỆCH".equals(s)) {
                                    totalChecked++;
                                    totalMismatched++;
                                    System.err.println("MISMATCH in " + sh.getSheetName()
                                            + " row " + (r.getRowNum() + 1) + " col " + (c.getColumnIndex() + 1)
                                            + " formula=" + c.getCellFormula());
                                }
                            }
                        }
                    }
                }
            }

            try (FileOutputStream fos = new FileOutputStream(outPath.toFile())) {
                wb.write(fos);
            }

            System.out.println("DT-03 generated: " + outPath);
            System.out.println("Total formula comparison cells: " + totalChecked
                    + " | Matched (KHỚP): " + totalMatched
                    + " | Mismatched (LỆCH): " + totalMismatched);
            if (totalMismatched > 0 || totalChecked == 0) {
                throw new IllegalStateException("DT-03 verification failed: mismatched=" + totalMismatched);
            }
        }
    }

    private static void buildRulesSheet(XSSFWorkbook wb, WbStyles st) {
        Sheet s = wb.createSheet("Quy tắc");
        setText(s.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN — BẢNG THAM SỐ QUY TẮC THÔNG TƯ 22/2021/TT-BGDĐT", st.title);
        setText(s.createRow(1), 0,
                "Thầy/cô có thể chỉnh sửa trực tiếp các ô ngưỡng ở Cột C dưới đây để kiểm thử độ nhạy công thức trên 5 sheet học sinh.",
                st.note);

        Row h = s.createRow(3);
        h.setHeightInPoints(25f);
        setText(h, 0, "Mã tham số", st.header);
        setText(h, 1, "Diễn giải quy định Thông tư 22/2021/TT-BGDĐT", st.header);
        setText(h, 2, "Giá trị ngưỡng", st.header);
        setText(h, 3, "Căn cứ pháp lý", st.header);

        Object[][] rules = {
                {"scoreSubjectsRequired", "Số môn tính điểm tối thiểu phải đạt ngưỡng cao (Tốt / Khá / Đạt)", 6, "Điều 9 khoản 2"},
                {"totAtLeast", "Mức TỐT — Điểm trung bình tối thiểu của ít nhất C5 môn tính điểm", 8.0, "Điều 9 khoản 2a"},
                {"totMinEach", "Mức TỐT — Điểm trung bình tối thiểu của tất cả các môn tính điểm còn lại", 6.5, "Điều 9 khoản 2a"},
                {"khaAtLeast", "Mức KHÁ — Điểm trung bình tối thiểu của ít nhất C5 môn tính điểm", 6.5, "Điều 9 khoản 2b"},
                {"khaMinEach", "Mức KHÁ — Điểm trung bình tối thiểu của tất cả các môn tính điểm còn lại", 5.0, "Điều 9 khoản 2b"},
                {"datAtLeast", "Mức ĐẠT — Điểm trung bình tối thiểu của ít nhất C5 môn tính điểm", 5.0, "Điều 9 khoản 2c"},
                {"datMinEach", "Mức ĐẠT — Điểm trung bình tối thiểu của tất cả các môn tính điểm còn lại", 3.5, "Điều 9 khoản 2c"},
                {"datMaxCommentFailures", "Mức ĐẠT — Số môn đánh giá bằng nhận xét xếp Chưa đạt tối đa cho phép", 1, "Điều 9 khoản 2c"},
                {"oneSubjectAdjustmentGap", "Độ chênh bậc tối thiểu để nâng 1 bậc khi chỉ vướng duy nhất 01 môn (2 = bật, 0 = tắt)", 2, "Điều 9 khoản 3"},
                {"excellenceScore", "Danh hiệu HỌC SINH XUẤT SẮC — Điểm trung bình môn tối thiểu", 9.0, "Điều 15 khoản 1a"},
                {"excellenceSubjectsRequired", "Danh hiệu HỌC SINH XUẤT SẮC — Số môn tối thiểu đạt từ C14 trở lên", 6, "Điều 15 khoản 1a"},
                {"maxAbsences", "Xét lên lớp — Tổng số buổi nghỉ tối đa cho phép trong cả năm học", 45, "Điều 12 khoản 1"}
        };

        for (int i = 0; i < rules.length; i++) {
            Row r = s.createRow(4 + i); // C5 .. C16
            r.setHeightInPoints(22f);
            setText(r, 0, (String) rules[i][0], st.center);
            setText(r, 1, (String) rules[i][1], st.left);
            Cell valCell = r.createCell(2);
            Object v = rules[i][2];
            if (v instanceof Integer iv) {
                valCell.setCellValue(iv);
                valCell.setCellStyle(st.editableInt);
            } else if (v instanceof Double dv) {
                valCell.setCellValue(dv);
                valCell.setCellStyle(st.editableDec);
            }
            setText(r, 3, (String) rules[i][3], st.center);
        }

        s.setColumnWidth(0, 28 * 256);
        s.setColumnWidth(1, 70 * 256);
        s.setColumnWidth(2, 18 * 256);
        s.setColumnWidth(3, 22 * 256);
    }

    private static void buildStudentSheet(XSSFWorkbook wb, WbStyles st, String sheetName, StudentFullData d) {
        Sheet s = wb.createSheet(sheetName);
        s.getPrintSetup().setLandscape(true);

        setText(s.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN — PHIẾU TÍNH TAY & ĐỐI CHIẾU KẾT QUẢ TT22 (DT-03)", st.title);
        setText(s.createRow(1), 0,
                "Học sinh: " + d.fullName() + " | Mã HS: " + d.studentCode()
                        + " | Lớp: " + d.className() + " | Năm học: " + d.yearName(),
                st.subtitle);
        setText(s.createRow(2), 0, "Trường hợp kiểm chứng: " + d.spec().purposeDescription(), st.note);
        setText(s.createRow(3), 0,
                "Công thức ĐTBmhk = ROUND((Tổng ĐĐGtx + 2*ĐĐGgk + 3*ĐĐGck)/(Số ĐĐGtx + 5), 1); ĐTBmcn = ROUND((ĐTBmhk1 + 2*ĐTBmhk2)/3, 1).",
                st.note);

        // Dòng 6 (index 5): Nhóm cột lớn
        Row grp = s.createRow(5);
        grp.setHeightInPoints(22f);
        String[] headers = {
                "STT", "Mã môn", "Tên môn học", "Hình thức",
                "HK1 TX1", "HK1 TX2", "HK1 TX3", "HK1 TX4", "HK1 CĐ", "HK1 GK(L1)", "HK1 GK(L2)", "HK1 CK(L1)", "HK1 CK(L2)",
                "ĐTBmhk1 (Công thức)", "ĐTBmhk1 (Hệ thống)", "HK1 Khớp?",
                "HK2 TX1", "HK2 TX2", "HK2 TX3", "HK2 TX4", "HK2 CĐ", "HK2 GK(L1)", "HK2 GK(L2)", "HK2 CK(L1)", "HK2 CK(L2)",
                "ĐTBmhk2 (Công thức)", "ĐTBmhk2 (Hệ thống)", "HK2 Khớp?",
                "ĐTBmcn (Công thức)", "ĐTBmcn (Hệ thống)", "CN Khớp?"
        };
        setText(grp, 0, "THÔNG TIN MÔN HỌC", st.header);
        for (int c = 1; c <= 3; c++) setText(grp, c, "", st.header);
        setText(grp, 4, "HỌC KỲ 1 — ĐIỂM THÀNH PHẦN & ĐỐI CHIẾU", st.header);
        for (int c = 5; c <= 15; c++) setText(grp, c, "", st.header);
        setText(grp, 16, "HỌC KỲ 2 — ĐIỂM THÀNH PHẦN & ĐỐI CHIẾU", st.header);
        for (int c = 17; c <= 27; c++) setText(grp, c, "", st.header);
        setText(grp, 28, "CẢ NĂM", st.header);
        for (int c = 29; c <= 30; c++) setText(grp, c, "", st.header);

        s.addMergedRegion(new CellRangeAddress(5, 5, 0, 3));
        s.addMergedRegion(new CellRangeAddress(5, 5, 4, 15));
        s.addMergedRegion(new CellRangeAddress(5, 5, 16, 27));
        s.addMergedRegion(new CellRangeAddress(5, 5, 28, 30));

        Row h = s.createRow(6);
        h.setHeightInPoints(28f);
        for (int c = 0; c < headers.length; c++) {
            setText(h, c, headers[c], st.header);
        }

        int startRow = 8; // Excel 1-based row 8 (index 7)
        int scoreCount = (int) d.subjects().stream().filter(sub -> "SCORE".equals(sub.mode())).count();
        int totalSubj = d.subjects().size();
        int scoreEndRow = startRow + scoreCount - 1;       // e.g. 16
        int commentStartRow = scoreEndRow + 1;             // e.g. 17
        int commentEndRow = startRow + totalSubj - 1;      // e.g. 19

        for (int idx = 0; idx < totalSubj; idx++) {
            SubjectInfo sub = d.subjects().get(idx);
            boolean commentMode = "COMMENT".equals(sub.mode());
            int rZero = 7 + idx;
            int rOne = rZero + 1;
            Row row = s.createRow(rZero);
            row.setHeightInPoints(21f);

            setInt(row, 0, idx + 1, st.intCell);
            setText(row, 1, sub.id(), st.center);
            setText(row, 2, sub.name(), st.left);
            setText(row, 3, commentMode ? "Nhận xét" : "Tính điểm", st.center);

            TermSubjectData t1 = d.hk1BySubj().get(sub.id());
            writeTermComponentCells(row, 4, t1, commentMode, st);
            // Col N (13): HK1 formula, Col O (14): HK1 system, Col P (15): HK1 match
            Cell fHk1 = row.createCell(13);
            if (commentMode) {
                fHk1.setCellFormula(buildCommentTermFormula("E", "I", "J", "K", "L", "M", rOne));
                fHk1.setCellStyle(st.formulaText);
                setText(row, 14, shortComment(t1 == null ? null : t1.storedComment()), st.center);
            } else {
                fHk1.setCellFormula(buildScoreTermFormula("E", "I", "J", "K", "L", "M", rOne));
                fHk1.setCellStyle(st.formulaDec);
                setDec(row, 14, t1 == null ? null : t1.storedAvg(), st.decCell);
            }
            setMatchFormula(row, 15, "N" + rOne, "O" + rOne, st);

            TermSubjectData t2 = d.hk2BySubj().get(sub.id());
            writeTermComponentCells(row, 16, t2, commentMode, st);
            // Col Z (25): HK2 formula, Col AA (26): HK2 system, Col AB (27): HK2 match
            Cell fHk2 = row.createCell(25);
            if (commentMode) {
                fHk2.setCellFormula(buildCommentTermFormula("Q", "U", "V", "W", "X", "Y", rOne));
                fHk2.setCellStyle(st.formulaText);
                setText(row, 26, shortComment(t2 == null ? null : t2.storedComment()), st.center);
            } else {
                fHk2.setCellFormula(buildScoreTermFormula("Q", "U", "V", "W", "X", "Y", rOne));
                fHk2.setCellStyle(st.formulaDec);
                setDec(row, 26, t2 == null ? null : t2.storedAvg(), st.decCell);
            }
            setMatchFormula(row, 27, "Z" + rOne, "AA" + rOne, st);

            // Col AC (28): Year formula, Col AD (29): Year system, Col AE (30): Year match
            Cell fYear = row.createCell(28);
            if (commentMode) {
                fYear.setCellFormula("Z" + rOne);
                fYear.setCellStyle(st.formulaText);
                setText(row, 29, shortComment(d.yearCommentBySubj().get(sub.id())), st.center);
            } else {
                fYear.setCellFormula("ROUND((N" + rOne + "+2*Z" + rOne + ")/3,1)");
                fYear.setCellStyle(st.formulaDec);
                setDec(row, 29, d.yearAvgBySubj().get(sub.id()), st.decCell);
            }
            setMatchFormula(row, 30, "AC" + rOne, "AD" + rOne, st);
        }

        // --- Khối tổng hợp Học tập, Rèn luyện, Danh hiệu, Xét lên lớp bằng công thức Excel ---
        int baseSummaryZero = 7 + totalSubj + 2; // cách 1 dòng trống (ví dụ index 21 -> Excel row 22)
        Row sh = s.createRow(baseSummaryZero - 1);
        sh.setHeightInPoints(24f);
        setText(sh, 1, "CHỈ TIÊU TỔNG HỢP THEO THÔNG TƯ 22", st.header);
        setText(sh, 2, "Mức rèn luyện / Nghỉ học", st.header);
        setText(sh, 3, "Bậc gốc", st.header);
        setText(sh, 4, "Bậc tối đa khi miễn 1 môn", st.header);
        setText(sh, 5, "Bậc sau Điều 9 K3", st.header);
        setText(sh, 6, "Kết quả (Công thức)", st.header);
        setText(sh, 7, "Kết quả (Hệ thống)", st.header);
        setText(sh, 8, "Khớp?", st.header);

        // 1) HK1 Learning (row L1)
        int rHk1Learn = baseSummaryZero + 1; // 1-based
        Row rowHk1Learn = s.createRow(rHk1Learn - 1);
        setText(rowHk1Learn, 1, "Mức học tập Học kỳ 1", st.left);
        setText(rowHk1Learn, 2, labelLevel(d.hk1Conduct()), st.center); // C{rHk1Learn} = HK1 conduct
        writeLearningFormulas(rowHk1Learn, rHk1Learn, "N", startRow, scoreEndRow, commentStartRow, commentEndRow, d.hk1Learning(), st);

        // 2) HK1 Award
        int rHk1Award = baseSummaryZero + 2;
        Row rowHk1Award = s.createRow(rHk1Award - 1);
        setText(rowHk1Award, 1, "Danh hiệu khen thưởng Học kỳ 1", st.left);
        setText(rowHk1Award, 2, "Tham chiếu Học tập & Rèn luyện HK1", st.center);
        writeAwardFormula(rowHk1Award, rHk1Award, "G" + rHk1Learn, "C" + rHk1Learn, "N", startRow, scoreEndRow, d.hk1Title(), st);

        // 3) HK2 Learning
        int rHk2Learn = baseSummaryZero + 3;
        Row rowHk2Learn = s.createRow(rHk2Learn - 1);
        setText(rowHk2Learn, 1, "Mức học tập Học kỳ 2", st.left);
        setText(rowHk2Learn, 2, labelLevel(d.hk2Conduct()), st.center); // C{rHk2Learn} = HK2 conduct
        writeLearningFormulas(rowHk2Learn, rHk2Learn, "Z", startRow, scoreEndRow, commentStartRow, commentEndRow, d.hk2Learning(), st);

        // 4) HK2 Award
        int rHk2Award = baseSummaryZero + 4;
        Row rowHk2Award = s.createRow(rHk2Award - 1);
        setText(rowHk2Award, 1, "Danh hiệu khen thưởng Học kỳ 2", st.left);
        setText(rowHk2Award, 2, "Tham chiếu Học tập & Rèn luyện HK2", st.center);
        writeAwardFormula(rowHk2Award, rHk2Award, "G" + rHk2Learn, "C" + rHk2Learn, "Z", startRow, scoreEndRow, d.hk2Title(), st);

        // 5) Year Conduct (Điều 8 TT22)
        int rYearCond = baseSummaryZero + 5;
        Row rowYearCond = s.createRow(rYearCond - 1);
        setText(rowYearCond, 1, "Mức rèn luyện Cả năm (Điều 8 TT22)", st.left);
        setText(rowYearCond, 2, "Từ RL HK1 & RL HK2", st.center);
        setText(rowYearCond, 3, "", st.center);
        setText(rowYearCond, 4, "", st.center);
        setText(rowYearCond, 5, "", st.center);
        Cell fCond = rowYearCond.createCell(6);
        String c1 = "C" + rHk1Learn;
        String c2 = "C" + rHk2Learn;
        fCond.setCellFormula("IF(" + c2 + "=\"Tốt\",IF(OR(" + c1 + "=\"Tốt\"," + c1 + "=\"Khá\"),\"Tốt\",\"Khá\"),"
                + "IF(" + c2 + "=\"Khá\",IF(" + c1 + "=\"Chưa đạt\",\"Đạt\",\"Khá\"),"
                + "IF(" + c2 + "=\"Đạt\",IF(" + c1 + "=\"Tốt\",\"Khá\",\"Đạt\"),\"Chưa đạt\")))");
        fCond.setCellStyle(st.formulaText);
        setText(rowYearCond, 7, labelLevel(d.yearConduct()), st.center);
        setMatchFormula(rowYearCond, 8, "G" + rYearCond, "H" + rYearCond, st);

        // 6) Year Learning (Điều 9 TT22 + Khoản 3)
        int rYearLearn = baseSummaryZero + 6;
        Row rowYearLearn = s.createRow(rYearLearn - 1);
        setText(rowYearLearn, 1, "Mức học tập Cả năm (Điều 9 TT22)", st.left);
        setInt(rowYearLearn, 2, d.yearTotalAbsences(), st.intCell); // C{rYearLearn} = tổng số buổi nghỉ cả năm
        writeLearningFormulas(rowYearLearn, rYearLearn, "AC", startRow, scoreEndRow, commentStartRow, commentEndRow, d.yearLearning(), st);

        // 7) Year Award (Điều 15 TT22)
        int rYearAward = baseSummaryZero + 7;
        Row rowYearAward = s.createRow(rYearAward - 1);
        setText(rowYearAward, 1, "Danh hiệu khen thưởng Cả năm (Điều 15 TT22)", st.left);
        setText(rowYearAward, 2, "Từ Học tập & Rèn luyện Cả năm", st.center);
        writeAwardFormula(rowYearAward, rYearAward, "G" + rYearLearn, "G" + rYearCond, "AC", startRow, scoreEndRow, d.yearTitle(), st);

        // 8) Promotion (Điều 12 TT22)
        int rPromo = baseSummaryZero + 8;
        Row rowPromo = s.createRow(rPromo - 1);
        setText(rowPromo, 1, "Kết quả xét lên lớp Cả năm (Điều 12 TT22)", st.left);
        setText(rowPromo, 2, "Số buổi nghỉ: " + d.yearTotalAbsences(), st.center);
        setText(rowPromo, 3, "", st.center);
        setText(rowPromo, 4, "", st.center);
        setText(rowPromo, 5, "", st.center);
        Cell fPromo = rowPromo.createCell(6);
        fPromo.setCellFormula("IF(C" + rYearLearn + ">'Quy tắc'!$C$16,\"Không được lên lớp\","
                + "IF(G" + rYearCond + "=\"Chưa đạt\",\"Rèn luyện trong hè\","
                + "IF(G" + rYearLearn + "=\"Chưa đạt\",\"Kiểm tra, đánh giá lại trong hè\",\"Được lên lớp\")))");
        fPromo.setCellStyle(st.formulaText);
        setText(rowPromo, 7, labelPromotion(d.promotionStatus()), st.center);
        setMatchFormula(rowPromo, 8, "G" + rPromo, "H" + rPromo, st);

        // Căn độ rộng cột
        s.setColumnWidth(0, 6 * 256);
        s.setColumnWidth(1, 36 * 256);
        s.setColumnWidth(2, 26 * 256);
        s.setColumnWidth(3, 13 * 256);
        for (int c = 4; c <= 12; c++) s.setColumnWidth(c, 10 * 256);
        for (int c = 13; c <= 15; c++) s.setColumnWidth(c, 15 * 256);
        for (int c = 16; c <= 24; c++) s.setColumnWidth(c, 10 * 256);
        for (int c = 25; c <= 30; c++) s.setColumnWidth(c, 15 * 256);
    }

    private static void writeLearningFormulas(
            Row row, int rOne, String col, int sStart, int sEnd, int cStart, int cEnd,
            String systemLevelCode, WbStyles st) {
        String sRange = col + "$" + sStart + ":" + col + "$" + sEnd;
        String cRange = col + "$" + cStart + ":" + col + "$" + cEnd;

        // Col D (index 3): Bậc gốc (4=Tốt, 3=Khá, 2=Đạt, 1=Chưa đạt)
        Cell fOrd = row.createCell(3);
        fOrd.setCellFormula(
                "IF(AND(COUNTIF(" + cRange + ",\"CĐ\")=0,MIN(" + sRange + ")>='Quy tắc'!$C$7,COUNTIF(" + sRange + ",\">=\"&'Quy tắc'!$C$6)>='Quy tắc'!$C$5),4,"
                + "IF(AND(COUNTIF(" + cRange + ",\"CĐ\")=0,MIN(" + sRange + ")>='Quy tắc'!$C$9,COUNTIF(" + sRange + ",\">=\"&'Quy tắc'!$C$8)>='Quy tắc'!$C$5),3,"
                + "IF(AND(COUNTIF(" + cRange + ",\"CĐ\")<='Quy tắc'!$C$12,MIN(" + sRange + ")>='Quy tắc'!$C$11,COUNTIF(" + sRange + ",\">=\"&'Quy tắc'!$C$10)>='Quy tắc'!$C$5),2,1)))");
        fOrd.setCellStyle(st.formulaInt);

        // Col E (index 4): Bậc cao nhất nếu miễn duy nhất 01 môn (4 hoặc 3 hoặc bậc gốc)
        Cell fBest = row.createCell(4);
        String canBeTot = "OR("
                + "AND(COUNTIF(" + cRange + ",\"CĐ\")=1,MIN(" + sRange + ")>='Quy tắc'!$C$7,COUNTIF(" + sRange + ",\">=\"&'Quy tắc'!$C$6)>='Quy tắc'!$C$5),"
                + "AND(COUNTIF(" + cRange + ",\"CĐ\")=0,COUNTIF(" + sRange + ",\"<\"&'Quy tắc'!$C$7)<=1,MIN(COUNT(" + sRange + "),COUNTIF(" + sRange + ",\">=\"&'Quy tắc'!$C$6)+1)>='Quy tắc'!$C$5)"
                + ")";
        String canBeKha = "OR("
                + "AND(COUNTIF(" + cRange + ",\"CĐ\")=1,MIN(" + sRange + ")>='Quy tắc'!$C$9,COUNTIF(" + sRange + ",\">=\"&'Quy tắc'!$C$8)>='Quy tắc'!$C$5),"
                + "AND(COUNTIF(" + cRange + ",\"CĐ\")=0,COUNTIF(" + sRange + ",\"<\"&'Quy tắc'!$C$9)<=1,MIN(COUNT(" + sRange + "),COUNTIF(" + sRange + ",\">=\"&'Quy tắc'!$C$8)+1)>='Quy tắc'!$C$5)"
                + ")";
        fBest.setCellFormula("IF(" + canBeTot + ",4,IF(" + canBeKha + ",3,D" + rOne + "))");
        fBest.setCellStyle(st.formulaInt);

        // Col F (index 5): Bậc sau Điều 9 khoản 3
        Cell fAdj = row.createCell(5);
        fAdj.setCellFormula("IF(AND('Quy tắc'!$C$13>0,D" + rOne + "<3,E" + rOne + ">=3,(E" + rOne + "-D" + rOne + ")>='Quy tắc'!$C$13),D" + rOne + "+1,D" + rOne + ")");
        fAdj.setCellStyle(st.formulaInt);

        // Col G (index 6): Tên mức học tập tiếng Việt
        Cell fLabel = row.createCell(6);
        fLabel.setCellFormula("IF(F" + rOne + "=4,\"Tốt\",IF(F" + rOne + "=3,\"Khá\",IF(F" + rOne + "=2,\"Đạt\",\"Chưa đạt\")))");
        fLabel.setCellStyle(st.formulaText);

        // Col H (index 7): Hệ thống & Col I (index 8): Khớp?
        setText(row, 7, labelLevel(systemLevelCode), st.center);
        setMatchFormula(row, 8, "G" + rOne, "H" + rOne, st);
    }

    private static void writeAwardFormula(
            Row row, int rOne, String learnRef, String condRef, String scoreCol, int sStart, int sEnd,
            String systemAwardCode, WbStyles st) {
        setText(row, 3, "", st.center);
        setText(row, 4, "", st.center);
        setText(row, 5, "", st.center);
        String sRange = scoreCol + "$" + sStart + ":" + scoreCol + "$" + sEnd;
        Cell fAward = row.createCell(6);
        fAward.setCellFormula("IF(AND(" + learnRef + "=\"Tốt\"," + condRef + "=\"Tốt\"),"
                + "IF(COUNTIF(" + sRange + ",\">=\"&'Quy tắc'!$C$14)>='Quy tắc'!$C$15,\"Học sinh Xuất sắc\",\"Học sinh Giỏi\"),"
                + "\"Không\")");
        fAward.setCellStyle(st.formulaText);
        setText(row, 7, labelAward(systemAwardCode), st.center);
        setMatchFormula(row, 8, "G" + rOne, "H" + rOne, st);
    }

    private static void buildSummarySheet(
            XSSFWorkbook wb, WbStyles st, List<StudentFullData> students,
            List<String> sheetNames, List<Integer> subjectCounts) {
        Sheet s = wb.createSheet("Tổng hợp");
        s.getPrintSetup().setLandscape(true);

        setText(s.createRow(0), 0,
                "TRƯỜNG THPT PHAN VĂN HỚN — BIÊN BẢN ĐỐI CHIẾU TÍNH TAY THÔNG TƯ 22/2021/TT-BGDĐT (DT-03)",
                st.title);
        setText(s.createRow(1), 0,
                "Đối chiếu tự động bằng công thức Excel giữa kết quả tính tay từ điểm thành phần và dữ liệu hệ thống lưu trữ trên 5 học sinh mẫu điển hình.",
                st.note);

        Row h = s.createRow(3);
        h.setHeightInPoints(26f);
        String[] cols = {
                "STT", "Mã HS", "Họ và tên", "Lớp", "Năm học", "Tình huống kiểm chứng có chủ đích",
                "Tổng ô đối chiếu", "Số ô KHỚP", "Số ô LỆCH", "Kết luận"
        };
        for (int c = 0; c < cols.length; c++) {
            setText(h, c, cols[c], st.header);
        }

        for (int i = 0; i < students.size(); i++) {
            StudentFullData d = students.get(i);
            String shRef = "'" + sheetNames.get(i) + "'";
            int subjEnd = 7 + subjectCounts.get(i);     // 1-based end of subject rows (e.g. 19)
            int sumStart = subjEnd + 3;                 // 1-based start of summary rows (e.g. 22)
            int sumEnd = sumStart + 7;                  // 8 summary rows (e.g. 29)

            int rOne = 5 + i;
            Row row = s.createRow(rOne - 1);
            row.setHeightInPoints(28f);

            setInt(row, 0, i + 1, st.intCell);
            setText(row, 1, d.studentCode(), st.center);
            setText(row, 2, d.fullName(), st.left);
            setText(row, 3, d.className(), st.center);
            setText(row, 4, d.yearName(), st.center);
            setText(row, 5, d.spec().purposeDescription(), st.leftWrap);

            String matchFormula = buildSheetCountFormula(shRef, subjEnd, sumStart, sumEnd, "KHỚP");
            String mismatchFormula = buildSheetCountFormula(shRef, subjEnd, sumStart, sumEnd, "LỆCH");

            Cell cTotal = row.createCell(6);
            cTotal.setCellFormula("H" + rOne + "+I" + rOne);
            cTotal.setCellStyle(st.formulaInt);

            Cell cOk = row.createCell(7);
            cOk.setCellFormula(matchFormula);
            cOk.setCellStyle(st.formulaInt);

            Cell cErr = row.createCell(8);
            cErr.setCellFormula(mismatchFormula);
            cErr.setCellStyle(st.formulaInt);

            Cell cStatus = row.createCell(9);
            cStatus.setCellFormula("IF(I" + rOne + "=0,\"KHỚP 100%\",\"CÓ LỆCH\")");
            cStatus.setCellStyle(st.matchCell);
        }

        int totalRowOne = 5 + students.size(); // row 10
        Row totalRow = s.createRow(totalRowOne - 1);
        totalRow.setHeightInPoints(25f);
        setText(totalRow, 0, "", st.header);
        setText(totalRow, 1, "TỔNG CỘNG TOÀN BỘ 5 HỌC SINH MẪU", st.header);
        for (int c = 2; c <= 5; c++) setText(totalRow, c, "", st.header);
        s.addMergedRegion(new CellRangeAddress(totalRowOne - 1, totalRowOne - 1, 1, 5));

        Cell sumTotal = totalRow.createCell(6);
        sumTotal.setCellFormula("SUM(G5:G" + (totalRowOne - 1) + ")");
        sumTotal.setCellStyle(st.formulaInt);

        Cell sumOk = totalRow.createCell(7);
        sumOk.setCellFormula("SUM(H5:H" + (totalRowOne - 1) + ")");
        sumOk.setCellStyle(st.formulaInt);

        Cell sumErr = totalRow.createCell(8);
        sumErr.setCellFormula("SUM(I5:I" + (totalRowOne - 1) + ")");
        sumErr.setCellStyle(st.formulaInt);

        Cell sumStatus = totalRow.createCell(9);
        sumStatus.setCellFormula("IF(I" + totalRowOne + "=0,\"ĐẠT TUYỆT ĐỐI (0 LỆCH)\",\"CẦN KIỂM TRA LẠI\")");
        sumStatus.setCellStyle(st.matchCell);

        // --- Khối chữ ký dành cho Giáo viên / Tổ chuyên môn (ĐỂ TRỐNG HOÀN TOÀN TÊN & CHỮ KÝ) ---
        int sigStart = totalRowOne + 2;
        setText(s.createRow(sigStart), 1,
                "PHẦN XÁC NHẬN CỦA GIÁO VIÊN / TỔ CHUYÊN MÔN KIỂM TRA ĐỐI CHIẾU:",
                st.subtitle);
        setText(s.createRow(sigStart + 1), 1,
                "Ngày kiểm tra: ........ / ........ / ..............",
                st.note);
        setText(s.createRow(sigStart + 2), 1,
                "Nhận xét của thầy/cô kiểm tra: ...........................................................................................................................",
                st.note);

        Row signHeader = s.createRow(sigStart + 4);
        setText(signHeader, 6, "Thầy/cô kiểm tra", st.subtitle);
        Row signSub = s.createRow(sigStart + 5);
        setText(signSub, 6, "(Ký và ghi rõ họ tên)", st.note);
        // Các dòng dưới để trống tuyệt đối cho thầy/cô ký trực tiếp trên bản in hoặc điền khi nghiệm thu.

        int[] widths = {6, 15, 25, 10, 22, 58, 16, 14, 14, 24};
        for (int c = 0; c < widths.length; c++) {
            s.setColumnWidth(c, widths[c] * 256);
        }
    }

    private static String buildSheetCountFormula(String shRef, int subjEnd, int sumStart, int sumEnd, String word) {
        return "COUNTIF(" + shRef + "!P8:P" + subjEnd + ",\"" + word + "\")"
                + "+COUNTIF(" + shRef + "!AB8:AB" + subjEnd + ",\"" + word + "\")"
                + "+COUNTIF(" + shRef + "!AE8:AE" + subjEnd + ",\"" + word + "\")"
                + "+COUNTIF(" + shRef + "!I" + sumStart + ":I" + sumEnd + ",\"" + word + "\")";
    }

    private static String buildScoreTermFormula(
            String txStartCol, String txEndCol, String gk1Col, String gk2Col, String ck1Col, String ck2Col, int r) {
        String txRange = txStartCol + r + ":" + txEndCol + r;
        String gkEff = "IF(" + gk1Col + r + "=\"V (P)\",IF(" + gk2Col + r + "=\"V (K)\",0," + gk2Col + r + "),IF(" + gk1Col + r + "=\"V (K)\",0," + gk1Col + r + "))";
        String ckEff = "IF(" + ck1Col + r + "=\"V (P)\",IF(" + ck2Col + r + "=\"V (K)\",0," + ck2Col + r + "),IF(" + ck1Col + r + "=\"V (K)\",0," + ck1Col + r + "))";
        return "ROUND((SUM(" + txRange + ")+2*" + gkEff + "+3*" + ckEff + ")/(COUNT(" + txRange + ")+COUNTIF(" + txRange + ",\"V (K)\")+5),1)";
    }

    private static String buildCommentTermFormula(
            String txStartCol, String txEndCol, String gk1Col, String gk2Col, String ck1Col, String ck2Col, int r) {
        String txRange = txStartCol + r + ":" + txEndCol + r;
        String gkOk = "IF(" + gk1Col + r + "=\"V (P)\"," + gk2Col + r + "=\"Đ\"," + gk1Col + r + "=\"Đ\")";
        String ckOk = "IF(" + ck1Col + r + "=\"V (P)\"," + ck2Col + r + "=\"Đ\"," + ck1Col + r + "=\"Đ\")";
        return "IF(AND(COUNTIF(" + txRange + ",\"CĐ\")+COUNTIF(" + txRange + ",\"V (K)\")=0," + gkOk + "," + ckOk + "),\"Đ\",\"CĐ\")";
    }

    private static void writeTermComponentCells(Row row, int startCol, TermSubjectData t, boolean commentMode, WbStyles st) {
        for (int i = 0; i < 5; i++) {
            CellAttempt att = (t != null && i < t.tx().size()) ? t.tx().get(i) : null;
            writeAttemptCell(row, startCol + i, att, commentMode, st);
        }
        writeAttemptCell(row, startCol + 5, t == null ? null : t.gk1(), commentMode, st);
        writeAttemptCell(row, startCol + 6, t == null ? null : t.gk2(), commentMode, st);
        writeAttemptCell(row, startCol + 7, t == null ? null : t.ck1(), commentMode, st);
        writeAttemptCell(row, startCol + 8, t == null ? null : t.ck2(), commentMode, st);
    }

    private static void writeAttemptCell(Row row, int col, CellAttempt a, boolean commentMode, WbStyles st) {
        if (a == null) {
            setText(row, col, "", st.center);
            return;
        }
        if ("EXCUSED".equals(a.absenceType())) {
            setText(row, col, "V (P)", st.center);
        } else if ("UNEXCUSED".equals(a.absenceType())) {
            setText(row, col, "V (K)", st.center);
        } else if (commentMode) {
            setText(row, col, shortComment(a.commentValue()), st.center);
        } else if (a.value() != null) {
            setDec(row, col, a.value(), st.decCell);
        } else {
            setText(row, col, "", st.center);
        }
    }

    private static void setMatchFormula(Row row, int col, String leftRef, String rightRef, WbStyles st) {
        Cell c = row.createCell(col);
        c.setCellFormula("IF(" + leftRef + "=" + rightRef + ",\"KHỚP\",\"LỆCH\")");
        c.setCellStyle(st.matchCell);
    }

    // --- Read-only PostgreSQL Loader ---

    private static StudentFullData loadStudentData(Connection conn, SampleSpec spec) throws SQLException {
        String studentCode;
        String fullName;
        String className;
        long classId;
        String yearName;

        try (PreparedStatement ps = conn.prepareStatement("""
                SELECT st.student_code, u.full_name, c.id, c.name, ay.name
                FROM enrollments e
                JOIN students st ON st.id = e.student_id
                JOIN users u ON u.id = st.id
                JOIN classes c ON c.id = e.class_id
                JOIN academic_years ay ON ay.id = e.academic_year_id
                WHERE e.student_id = ? AND e.academic_year_id = ?
                """)) {
            ps.setLong(1, spec.studentId());
            ps.setLong(2, spec.academicYearId());
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    throw new IllegalStateException("Student not found: " + spec.studentId());
                }
                studentCode = rs.getString(1);
                fullName = rs.getString(2);
                classId = rs.getLong(3);
                className = rs.getString(4);
                yearName = rs.getString(5);
            }
        }

        long hk1Id = 0;
        long hk2Id = 0;
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT id, term_number FROM terms WHERE academic_year_id = ? ORDER BY term_number")) {
            ps.setLong(1, spec.academicYearId());
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    int tn = rs.getInt(2);
                    if (tn == 1) hk1Id = rs.getLong(1);
                    if (tn == 2) hk2Id = rs.getLong(1);
                }
            }
        }

        List<SubjectInfo> subjects = new ArrayList<>();
        try (PreparedStatement ps = conn.prepareStatement("""
                SELECT s.id, s.name, s.evaluation_mode, s.is_compulsory
                FROM subject_year_results syr
                JOIN subjects s ON s.id = syr.subject_id
                WHERE syr.student_id = ? AND syr.academic_year_id = ?
                ORDER BY (s.evaluation_mode = 'SCORE') DESC, s.is_compulsory DESC, s.id ASC
                """)) {
            ps.setLong(1, spec.studentId());
            ps.setLong(2, spec.academicYearId());
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    subjects.add(new SubjectInfo(rs.getString(1), rs.getString(2), rs.getString(3), rs.getBoolean(4)));
                }
            }
        }

        Map<String, TermSubjectData> hk1Map = loadTermSubjectData(conn, spec.studentId(), classId, hk1Id, subjects);
        Map<String, TermSubjectData> hk2Map = loadTermSubjectData(conn, spec.studentId(), classId, hk2Id, subjects);

        Map<String, Double> yearAvg = new HashMap<>();
        Map<String, String> yearComment = new HashMap<>();
        try (PreparedStatement ps = conn.prepareStatement("""
                SELECT subject_id, avg_score, comment_value
                FROM subject_year_results
                WHERE student_id = ? AND academic_year_id = ?
                """)) {
            ps.setLong(1, spec.studentId());
            ps.setLong(2, spec.academicYearId());
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    String sid = rs.getString(1);
                    if (rs.getBigDecimal(2) != null) yearAvg.put(sid, rs.getBigDecimal(2).doubleValue());
                    yearComment.put(sid, rs.getString(3));
                }
            }
        }

        String[] hk1Sum = loadTermSummary(conn, spec.studentId(), hk1Id);
        String[] hk2Sum = loadTermSummary(conn, spec.studentId(), hk2Id);

        String yearLearning = null, yearConduct = null, yearTitle = null, promo = null;
        int totalAbs = 0;
        try (PreparedStatement ps = conn.prepareStatement("""
                SELECT learning_result, conduct_result, title, promotion_status,
                       COALESCE(excused_absences, 0) + COALESCE(unexcused_absences, 0)
                FROM student_year_results
                WHERE student_id = ? AND academic_year_id = ?
                """)) {
            ps.setLong(1, spec.studentId());
            ps.setLong(2, spec.academicYearId());
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    yearLearning = rs.getString(1);
                    yearConduct = rs.getString(2);
                    yearTitle = rs.getString(3);
                    promo = rs.getString(4);
                    totalAbs = rs.getInt(5);
                }
            }
        }

        return new StudentFullData(
                spec, studentCode, fullName, className, yearName, hk1Id, hk2Id,
                subjects, hk1Map, hk2Map, yearAvg, yearComment,
                hk1Sum[0], hk1Sum[1], hk1Sum[2],
                hk2Sum[0], hk2Sum[1], hk2Sum[2],
                yearLearning, yearConduct, yearTitle, promo, totalAbs);
    }

    private static Map<String, TermSubjectData> loadTermSubjectData(
            Connection conn, long studentId, long classId, long termId, List<SubjectInfo> subjects) throws SQLException {
        Map<String, Double> storedAvg = new HashMap<>();
        Map<String, String> storedComment = new HashMap<>();
        try (PreparedStatement ps = conn.prepareStatement("""
                SELECT subject_id, avg_score, comment_value
                FROM subject_term_results
                WHERE student_id = ? AND term_id = ?
                """)) {
            ps.setLong(1, studentId);
            ps.setLong(2, termId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    String sid = rs.getString(1);
                    if (rs.getBigDecimal(2) != null) storedAvg.put(sid, rs.getBigDecimal(2).doubleValue());
                    storedComment.put(sid, rs.getString(3));
                }
            }
        }

        Map<String, TreeMap<Integer, CellAttempt>> txBySubj = new HashMap<>();
        Map<String, CellAttempt> gk1 = new HashMap<>(), gk2 = new HashMap<>();
        Map<String, CellAttempt> ck1 = new HashMap<>(), ck2 = new HashMap<>();

        try (PreparedStatement ps = conn.prepareStatement("""
                SELECT a.subject_id, a.assessment_type, a.ordinal, sc.attempt,
                       sc.value, sc.comment_value, sc.absence_type
                FROM scores sc
                JOIN assessments a ON a.id = sc.assessment_id
                WHERE sc.student_id = ? AND a.class_id = ? AND a.term_id = ?
                ORDER BY a.subject_id, a.ordinal, sc.attempt
                """)) {
            ps.setLong(1, studentId);
            ps.setLong(2, classId);
            ps.setLong(3, termId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    String sid = rs.getString(1);
                    String type = rs.getString(2);
                    int ord = rs.getInt(3);
                    int att = rs.getInt(4);
                    Double val = rs.getBigDecimal(5) == null ? null : rs.getBigDecimal(5).doubleValue();
                    CellAttempt cell = new CellAttempt(val, rs.getString(6), rs.getString(7));
                    if ("TX".equals(type) && att == 1) {
                        txBySubj.computeIfAbsent(sid, k -> new TreeMap<>()).put(ord, cell);
                    } else if ("MIDTERM".equals(type)) {
                        if (att == 1) gk1.put(sid, cell); else gk2.put(sid, cell);
                    } else if ("FINAL".equals(type)) {
                        if (att == 1) ck1.put(sid, cell); else ck2.put(sid, cell);
                    }
                }
            }
        }

        Map<String, TermSubjectData> out = new HashMap<>();
        for (SubjectInfo s : subjects) {
            List<CellAttempt> txList = new ArrayList<>(txBySubj.getOrDefault(s.id(), new TreeMap<>()).values());
            out.put(s.id(), new TermSubjectData(
                    txList, gk1.get(s.id()), gk2.get(s.id()), ck1.get(s.id()), ck2.get(s.id()),
                    storedAvg.get(s.id()), storedComment.get(s.id())));
        }
        return out;
    }

    private static String[] loadTermSummary(Connection conn, long studentId, long termId) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement("""
                SELECT learning_result, conduct_result, title
                FROM student_term_results
                WHERE student_id = ? AND term_id = ?
                """)) {
            ps.setLong(1, studentId);
            ps.setLong(2, termId);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return new String[]{rs.getString(1), rs.getString(2), rs.getString(3)};
                }
            }
        }
        return new String[]{null, null, null};
    }

    // --- Styling & Formatting Helpers ---

    record WbStyles(
            CellStyle title, CellStyle subtitle, CellStyle note, CellStyle header,
            CellStyle center, CellStyle left, CellStyle leftWrap,
            CellStyle intCell, CellStyle decCell,
            CellStyle editableInt, CellStyle editableDec,
            CellStyle formulaInt, CellStyle formulaDec, CellStyle formulaText, CellStyle matchCell) {}

    private static WbStyles createStyles(Workbook wb) {
        Font fTitle = font(wb, 13, true, IndexedColors.DARK_BLUE.getIndex(), false);
        Font fSub = font(wb, 11, true, IndexedColors.BLACK.getIndex(), false);
        Font fNote = font(wb, 10, false, IndexedColors.GREY_80_PERCENT.getIndex(), true);
        Font fHeader = font(wb, 10, true, IndexedColors.WHITE.getIndex(), false);
        Font fBody = font(wb, 10, false, IndexedColors.BLACK.getIndex(), false);
        Font fBold = font(wb, 10, true, IndexedColors.DARK_BLUE.getIndex(), false);
        Font fMatch = font(wb, 10, true, IndexedColors.DARK_GREEN.getIndex(), false);

        DataFormat df = wb.createDataFormat();

        CellStyle title = wb.createCellStyle();
        title.setFont(fTitle);

        CellStyle subtitle = wb.createCellStyle();
        subtitle.setFont(fSub);

        CellStyle note = wb.createCellStyle();
        note.setFont(fNote);

        CellStyle header = bordered(wb, fHeader, HorizontalAlignment.CENTER);
        header.setFillForegroundColor(IndexedColors.DARK_BLUE.getIndex());
        header.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        header.setWrapText(true);

        CellStyle center = bordered(wb, fBody, HorizontalAlignment.CENTER);
        CellStyle left = bordered(wb, fBody, HorizontalAlignment.LEFT);
        CellStyle leftWrap = bordered(wb, fBody, HorizontalAlignment.LEFT);
        leftWrap.setWrapText(true);

        CellStyle intCell = bordered(wb, fBody, HorizontalAlignment.CENTER);
        intCell.setDataFormat(df.getFormat("0"));

        CellStyle decCell = bordered(wb, fBody, HorizontalAlignment.CENTER);
        decCell.setDataFormat(df.getFormat("0.0"));

        CellStyle editableInt = bordered(wb, fBold, HorizontalAlignment.CENTER);
        editableInt.setFillForegroundColor(IndexedColors.LIGHT_YELLOW.getIndex());
        editableInt.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        editableInt.setDataFormat(df.getFormat("0"));

        CellStyle editableDec = bordered(wb, fBold, HorizontalAlignment.CENTER);
        editableDec.setFillForegroundColor(IndexedColors.LIGHT_YELLOW.getIndex());
        editableDec.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        editableDec.setDataFormat(df.getFormat("0.0"));

        CellStyle formulaInt = bordered(wb, fBold, HorizontalAlignment.CENTER);
        formulaInt.setFillForegroundColor(IndexedColors.PALE_BLUE.getIndex());
        formulaInt.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        formulaInt.setDataFormat(df.getFormat("0"));

        CellStyle formulaDec = bordered(wb, fBold, HorizontalAlignment.CENTER);
        formulaDec.setFillForegroundColor(IndexedColors.PALE_BLUE.getIndex());
        formulaDec.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        formulaDec.setDataFormat(df.getFormat("0.0"));

        CellStyle formulaText = bordered(wb, fBold, HorizontalAlignment.CENTER);
        formulaText.setFillForegroundColor(IndexedColors.PALE_BLUE.getIndex());
        formulaText.setFillPattern(FillPatternType.SOLID_FOREGROUND);

        CellStyle matchCell = bordered(wb, fMatch, HorizontalAlignment.CENTER);
        matchCell.setFillForegroundColor(IndexedColors.LIGHT_GREEN.getIndex());
        matchCell.setFillPattern(FillPatternType.SOLID_FOREGROUND);

        return new WbStyles(
                title, subtitle, note, header, center, left, leftWrap,
                intCell, decCell, editableInt, editableDec,
                formulaInt, formulaDec, formulaText, matchCell);
    }

    private static Font font(Workbook wb, int pt, boolean bold, short color, boolean italic) {
        Font f = wb.createFont();
        f.setFontName("Times New Roman");
        f.setFontHeightInPoints((short) pt);
        f.setBold(bold);
        f.setColor(color);
        f.setItalic(italic);
        return f;
    }

    private static CellStyle bordered(Workbook wb, Font font, HorizontalAlignment align) {
        CellStyle cs = wb.createCellStyle();
        cs.setFont(font);
        cs.setAlignment(align);
        cs.setVerticalAlignment(VerticalAlignment.CENTER);
        cs.setBorderTop(BorderStyle.THIN);
        cs.setBorderBottom(BorderStyle.THIN);
        cs.setBorderLeft(BorderStyle.THIN);
        cs.setBorderRight(BorderStyle.THIN);
        return cs;
    }

    private static void setText(Row r, int c, String val, CellStyle cs) {
        Cell cell = r.createCell(c, CellType.STRING);
        cell.setCellValue(val == null ? "" : val);
        cell.setCellStyle(cs);
    }

    private static void setInt(Row r, int c, Integer val, CellStyle cs) {
        Cell cell = r.createCell(c);
        if (val != null) cell.setCellValue(val); else cell.setBlank();
        cell.setCellStyle(cs);
    }

    private static void setDec(Row r, int c, Double val, CellStyle cs) {
        Cell cell = r.createCell(c);
        if (val != null) cell.setCellValue(val); else cell.setBlank();
        cell.setCellStyle(cs);
    }

    private static String shortComment(String c) {
        if ("DAT".equals(c)) return "Đ";
        if ("CHUA_DAT".equals(c)) return "CĐ";
        return "";
    }

    private static String labelLevel(String lv) {
        if (lv == null) return "";
        return switch (lv) {
            case "TOT" -> "Tốt";
            case "KHA" -> "Khá";
            case "DAT" -> "Đạt";
            case "CHUA_DAT" -> "Chưa đạt";
            default -> lv;
        };
    }

    private static String labelAward(String aw) {
        if (aw == null || aw.isBlank()) return "Không";
        return switch (aw) {
            case "HS_XUAT_SAC" -> "Học sinh Xuất sắc";
            case "HS_GIOI" -> "Học sinh Giỏi";
            default -> aw;
        };
    }

    private static String labelPromotion(String pr) {
        if (pr == null) return "";
        return switch (pr) {
            case "LEN_LOP" -> "Được lên lớp";
            case "REN_LUYEN_HE" -> "Rèn luyện trong hè";
            case "KIEM_TRA_LAI" -> "Kiểm tra, đánh giá lại trong hè";
            case "O_LAI" -> "Không được lên lớp";
            default -> pr;
        };
    }
}
