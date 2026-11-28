package vn.edu.thptphanvanhon.backend.modules.transfer;

import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.ClassEntity;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Term;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.ClassEntityRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.TermRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.Tt22GradingDtos.*;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22GradingService;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22GradingService.ClassAnnualExportDto;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22GradingService.ClassAnnualStudentExportRow;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22GradingService.ExcelCellMutation;
import vn.edu.thptphanvanhon.backend.modules.grading.service.Tt22GradingService.GradebookExcelApplyOutcome;
import vn.edu.thptphanvanhon.backend.modules.transfer.ExcelStyleKit.Styles;
import vn.edu.thptphanvanhon.backend.modules.transfer.TransferDtos.*;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GradingExcelService {

    private static final Pattern META_CLASS_ID = Pattern.compile("Mã lớp:\\s*(\\d+)");
    private static final Pattern META_TERM_ID = Pattern.compile("Mã học kỳ:\\s*(\\d+)");
    private static final Pattern META_SUBJECT_ID = Pattern.compile("Mã môn:\\s*([A-Za-z0-9_]+)");

    private final Tt22GradingService tt22;
    private final ClassEntityRepository classes;
    private final TermRepository terms;
    private final AcademicAccess access;
    private final JdbcTemplate jdbc;

    private record ExcelScoreSpec(String headerLabel, String columnKey, int attempt, boolean isPeriodicMakeup, String l1HeaderLabel) {}

    public ResponseEntity<byte[]> exportGradebook(Long classId, String subjectId, Long termId, UserPrincipal p) {
        Tt22GradebookDto gb = tt22.getGradebook(classId, subjectId, termId, p);
        return renderGradebookWorkbook(gb, false);
    }

    public ResponseEntity<byte[]> exportGradebookTemplate(Long classId, String subjectId, Long termId, UserPrincipal p) {
        if (!access.schoolReader(p) && !access.teaches(p, classId, subjectId, termId)) {
            AcademicAccess.denied();
        }
        Tt22GradebookDto gb = tt22.getGradebook(classId, subjectId, termId, p);
        return renderGradebookWorkbook(gb, true);
    }

    private ResponseEntity<byte[]> renderGradebookWorkbook(Tt22GradebookDto gb, boolean blankTemplate) {
        ClassEntity schoolClass = required(classes.findById(gb.classId()));
        Term term = required(terms.findById(gb.termId()));
        String teacherName = lookupAssignedTeacherName(gb.classId(), gb.subjectId(), gb.termId());
        List<ExcelScoreSpec> scoreSpecs = buildExcelScoreSpecs(gb.columns());
        boolean commentMode = "COMMENT".equals(gb.evaluationMode());

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);
            Sheet sheet = wb.createSheet("So diem");

            Row r0 = sheet.createRow(0);
            ExcelStyleKit.setText(r0, 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());

            Row r1 = sheet.createRow(1);
            ExcelStyleKit.setText(r1, 0,
                    (blankTemplate ? "TỆP MẪU NHẬP ĐIỂM BỘ MÔN — NĂM HỌC " : "SỔ ĐIỂM BỘ MÔN — NĂM HỌC ")
                            + schoolClass.getAcademicYear().getName() + " — HK" + term.getTermNumber(),
                    styles.titleHeader());

            Row r2 = sheet.createRow(2);
            ExcelStyleKit.setText(r2, 0,
                    "Lớp: " + gb.className() + " | Môn: " + gb.subjectName() + " | Giáo viên giảng dạy: " + teacherName,
                    styles.metaText());

            Row r3 = sheet.createRow(3);
            ExcelStyleKit.setText(r3, 0,
                    "Mã lớp: " + gb.classId() + " | Mã học kỳ: " + gb.termId() + " | Mã môn: " + gb.subjectId()
                            + " | Đánh giá: " + (commentMode ? "Nhận xét" : "Tính điểm"),
                    styles.metaText());

            Row r4 = sheet.createRow(4);
            ExcelStyleKit.setText(r4, 0,
                    commentMode
                            ? "Quy ước nhập: Đ = Đạt, CĐ = Chưa đạt; V (P) = Vắng có phép, V (K) = Vắng không phép; L2 chỉ nhập khi L1 là V (P)."
                            : "Quy ước nhập: Điểm từ 0 đến 10 (tối đa 1 chữ số thập phân); V (P) = Vắng có phép, V (K) = Vắng không phép; L2 chỉ nhập khi L1 là V (P).",
                    styles.noteItalic());

            Row header = sheet.createRow(6);
            header.setHeightInPoints(26f);
            int colIdx = 0;
            ExcelStyleKit.setText(header, colIdx++, "STT", styles.tableHeader());
            ExcelStyleKit.setText(header, colIdx++, "Mã HS", styles.tableHeader());
            ExcelStyleKit.setText(header, colIdx++, "Họ và tên", styles.tableHeader());
            for (ExcelScoreSpec spec : scoreSpecs) {
                ExcelStyleKit.setText(header, colIdx++, spec.headerLabel(), styles.tableHeader());
            }
            ExcelStyleKit.setText(header, colIdx, "ĐTBmhk", styles.tableHeader());

            Map<String, Long> assessmentIdByKey = new HashMap<>();
            for (ColumnDto c : gb.columns()) {
                if (c.assessmentId() != null) {
                    assessmentIdByKey.put(c.key(), c.assessmentId());
                }
            }

            int rowNum = 7;
            int stt = 1;
            for (GradebookStudentDto st : gb.students()) {
                Row row = sheet.createRow(rowNum++);
                ExcelStyleKit.setInt(row, 0, stt++, styles.integerCell());
                ExcelStyleKit.setText(row, 1, st.studentCode(), styles.centerText());
                ExcelStyleKit.setText(row, 2, st.fullName(), styles.leftText());

                Map<String, StudentCellDto> byAssessmentAttempt = new HashMap<>();
                for (StudentCellDto c : st.scores()) {
                    byAssessmentAttempt.put(c.assessmentId() + ":" + c.attempt(), c);
                }

                int cIdx = 3;
                for (ExcelScoreSpec spec : scoreSpecs) {
                    if (blankTemplate) {
                        ExcelStyleKit.setText(row, cIdx++, "", styles.centerText());
                        continue;
                    }
                    Long aId = assessmentIdByKey.get(spec.columnKey());
                    StudentCellDto cell = aId == null ? null : byAssessmentAttempt.get(aId + ":" + spec.attempt());
                    writeStudentScoreCell(row, cIdx++, cell, commentMode, styles);
                }

                if (blankTemplate || st.result() == null) {
                    ExcelStyleKit.setText(row, cIdx, "", styles.centerText());
                } else if (commentMode) {
                    String cv = st.result().commentValue();
                    ExcelStyleKit.setText(row, cIdx, formatCommentShort(cv), styles.centerText());
                } else if (st.result().average() != null) {
                    ExcelStyleKit.setDecimal(row, cIdx, st.result().average(), styles.numberOneDec());
                } else {
                    ExcelStyleKit.setText(row, cIdx, "", styles.centerText());
                }
            }

            sheet.setColumnWidth(0, 6 * 256);
            sheet.setColumnWidth(1, 15 * 256);
            sheet.setColumnWidth(2, 28 * 256);
            for (int i = 0; i < scoreSpecs.size(); i++) {
                sheet.setColumnWidth(3 + i, 11 * 256);
            }
            sheet.setColumnWidth(3 + scoreSpecs.size(), 12 * 256);

            String prefix = (blankTemplate ? "mau-nhap-diem-" : "so-diem-")
                    + gb.className() + "-" + gb.subjectId() + "-hk" + term.getTermNumber();
            return ExcelStyleKit.toXlsxResponse(wb, prefix);
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể tạo tệp sổ điểm Excel.");
        }
    }

    private static void writeStudentScoreCell(Row row, int colIdx, StudentCellDto cell, boolean commentMode, Styles styles) {
        if (cell == null) {
            ExcelStyleKit.setText(row, colIdx, "", styles.centerText());
            return;
        }
        if ("EXCUSED".equals(cell.absenceType())) {
            ExcelStyleKit.setText(row, colIdx, "V (P)", styles.centerText());
            return;
        }
        if ("UNEXCUSED".equals(cell.absenceType())) {
            ExcelStyleKit.setText(row, colIdx, "V (K)", styles.centerText());
            return;
        }
        if (commentMode) {
            ExcelStyleKit.setText(row, colIdx, formatCommentShort(cell.commentValue()), styles.centerText());
        } else if (cell.value() != null) {
            ExcelStyleKit.setDecimal(row, colIdx, cell.value(), styles.numberOneDec());
        } else {
            ExcelStyleKit.setText(row, colIdx, "", styles.centerText());
        }
    }

    private static String formatCommentShort(String commentValue) {
        if ("DAT".equals(commentValue)) return "Đ";
        if ("CHUA_DAT".equals(commentValue)) return "CĐ";
        return "";
    }

    private record ParsedGradebookImport(
            GradebookImportPreviewDto preview,
            Map<Long, List<ExcelCellMutation>> mutationsByStudent) {}

    public GradebookImportPreviewDto previewGradebookImport(
            Long classId, String subjectId, Long termId, MultipartFile file, UserPrincipal p) {
        if (termId == null) {
            throw invalid("Thiếu tham số mã học kỳ (termId).");
        }
        if (!access.teaches(p, classId, subjectId, termId)) {
            AcademicAccess.denied();
        }
        byte[] bytes = ExcelStyleKit.readUploadedBytes(file);
        String previewToken = computeGradebookPreviewToken(classId, subjectId, termId, bytes);
        return parseAndValidateGradebookImport(classId, subjectId, termId, bytes, previewToken, p).preview();
    }

    @Transactional
    public GradebookImportResultDto confirmGradebookImport(
            Long classId, String subjectId, Long termId, Long expectedVersion, String previewToken,
            MultipartFile file, UserPrincipal p) {
        if (termId == null) {
            throw invalid("Thiếu tham số mã học kỳ (termId).");
        }
        if (!access.teaches(p, classId, subjectId, termId)) {
            AcademicAccess.denied();
        }
        byte[] bytes = ExcelStyleKit.readUploadedBytes(file);
        String expectedToken = computeGradebookPreviewToken(classId, subjectId, termId, bytes);
        ExcelStyleKit.verifyPreviewToken(expectedToken, previewToken);
        if (expectedVersion == null) {
            throw invalid("Thiếu tham số phiên bản sổ điểm (version).");
        }

        ParsedGradebookImport parsed = parseAndValidateGradebookImport(classId, subjectId, termId, bytes, expectedToken, p);
        GradebookImportPreviewDto preview = parsed.preview();

        if ("LOCKED".equals(preview.gradebookStatus()) || "PUBLISHED".equals(preview.gradebookStatus())) {
            throw new AppException(HttpStatus.CONFLICT, "GRADEBOOK_LOCKED",
                    "Sổ điểm đã khóa hoặc công bố, không thể nhập trực tiếp từ Excel. Vui lòng gửi yêu cầu sửa điểm.");
        }
        if (expectedVersion != preview.version()) {
            throw new AppException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "Phiên bản sổ điểm đã thay đổi kể từ lúc xem trước. Vui lòng tải lại và xem trước lại.");
        }
        if (!preview.canImport()) {
            String summary = !preview.fileErrors().isEmpty()
                    ? String.join("; ", preview.fileErrors())
                    : "Tệp Excel có " + preview.errorRowCount() + " dòng lỗi. Không lưu bất kỳ dòng nào.";
            throw new AppException(HttpStatus.valueOf(422), "IMPORT_VALIDATION_FAILED", summary);
        }

        GradebookExcelApplyOutcome outcome = tt22.applyExcelImport(
                classId, subjectId, termId, expectedVersion, parsed.mutationsByStudent(), expectedToken, p);
        return new GradebookImportResultDto(outcome.importedRows(), outcome.updatedCells(), outcome.gradebook());
    }

    private static String computeGradebookPreviewToken(Long classId, String subjectId, Long termId, byte[] bytes) {
        return ExcelStyleKit.sha256Hex(
                "GRADEBOOK_IMPORT|" + classId + "|" + subjectId.trim().toUpperCase(Locale.ROOT) + "|" + termId + "|",
                bytes);
    }

    private ParsedGradebookImport parseAndValidateGradebookImport(
            Long classId, String subjectId, Long termId, byte[] bytes, String previewToken, UserPrincipal p) {
        Tt22GradebookDto gb = tt22.getGradebook(classId, subjectId, termId, p);
        List<ExcelScoreSpec> scoreSpecs = buildExcelScoreSpecs(gb.columns());
        boolean commentMode = "COMMENT".equals(gb.evaluationMode());

        Map<String, GradebookStudentDto> rosterByCode = new LinkedHashMap<>();
        for (GradebookStudentDto st : gb.students()) {
            rosterByCode.put(st.studentCode().trim().toUpperCase(Locale.ROOT), st);
        }
        Map<String, Long> assessmentIdByKey = new HashMap<>();
        for (ColumnDto c : gb.columns()) {
            if (c.assessmentId() != null) {
                assessmentIdByKey.put(c.key(), c.assessmentId());
            }
        }

        List<String> fileErrors = new ArrayList<>();
        if ("LOCKED".equals(gb.status()) || "PUBLISHED".equals(gb.status())) {
            fileErrors.add("Sổ điểm đã khóa hoặc công bố, không thể nhập trực tiếp từ Excel. Vui lòng gửi yêu cầu sửa điểm.");
        }

        try (XSSFWorkbook wb = ExcelStyleKit.openXlsx(bytes)) {
            if (wb.getNumberOfSheets() == 0) {
                throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EXCEL_FILE", "Tệp Excel không có trang tính nào.");
            }
            Sheet sheet = wb.getSheetAt(0);
            FormulaEvaluator evaluator = wb.getCreationHelper().createFormulaEvaluator();

            checkGradebookSheetMetadata(sheet, evaluator, gb, fileErrors);

            int headerRowIdx = findHeaderRowIndex(sheet, evaluator, "Mã HS");
            if (headerRowIdx < 0) {
                List<String> expectedCols = new ArrayList<>();
                expectedCols.add("Mã HS");
                expectedCols.add("Họ và tên");
                scoreSpecs.forEach(s -> expectedCols.add(s.headerLabel()));
                throw new AppException(HttpStatus.BAD_REQUEST, "MISSING_REQUIRED_COLUMNS",
                        "Không tìm thấy dòng tiêu đề cột bắt buộc: " + String.join(", ", expectedCols));
            }

            Row headerRow = sheet.getRow(headerRowIdx);
            Map<String, Integer> colIndexByNormHeader = new LinkedHashMap<>();
            int maxCol = Math.max(headerRow.getLastCellNum(), (short) 20);
            for (int c = 0; c < maxCol; c++) {
                String h = ExcelStyleKit.readCellString(headerRow.getCell(c), evaluator);
                if (!h.isEmpty()) {
                    colIndexByNormHeader.putIfAbsent(normalizeHeader(h), c);
                }
            }

            List<String> missingCols = new ArrayList<>();
            Integer codeCol = colIndexByNormHeader.get(normalizeHeader("Mã HS"));
            if (codeCol == null) {
                missingCols.add("Mã HS");
            }
            Integer nameCol = colIndexByNormHeader.get(normalizeHeader("Họ và tên"));
            Map<String, Integer> scoreColIdx = new LinkedHashMap<>();
            for (ExcelScoreSpec spec : scoreSpecs) {
                Integer idx = findScoreColumnIndex(colIndexByNormHeader, spec);
                if (idx == null) {
                    missingCols.add(spec.headerLabel());
                } else {
                    scoreColIdx.put(spec.headerLabel(), idx);
                }
            }
            if (!missingCols.isEmpty()) {
                throw new AppException(HttpStatus.BAD_REQUEST, "MISSING_REQUIRED_COLUMNS",
                        "Tệp Excel thiếu các cột bắt buộc: " + String.join(", ", missingCols));
            }

            int maxUsedCol = colIndexByNormHeader.values().stream().mapToInt(Integer::intValue).max().orElse(12);
            List<GradebookImportRowDto> rowDtos = new ArrayList<>();
            Map<Long, List<ExcelCellMutation>> mutationsByStudent = new LinkedHashMap<>();
            Set<String> seenStudentCodes = new HashSet<>();
            int validRowCount = 0;
            int errorRowCount = 0;
            int totalChangedCells = 0;

            for (int r = headerRowIdx + 1; r <= sheet.getLastRowNum(); r++) {
                Row row = sheet.getRow(r);
                if (ExcelStyleKit.isRowBlank(row, maxUsedCol, evaluator)) {
                    continue;
                }
                int excelRowNumber = r + 1;
                String rawCode = ExcelStyleKit.readCellString(row.getCell(codeCol), evaluator).trim();
                String rawName = nameCol == null ? "" : ExcelStyleKit.readCellString(row.getCell(nameCol), evaluator).trim();
                List<String> rowErrors = new ArrayList<>();

                GradebookStudentDto matchedStudent = null;
                if (rawCode.isEmpty()) {
                    rowErrors.add("Thiếu Mã HS ở dòng " + excelRowNumber);
                } else {
                    String normCode = rawCode.toUpperCase(Locale.ROOT);
                    if (!seenStudentCodes.add(normCode)) {
                        rowErrors.add("Trùng Mã HS '" + rawCode + "' trong cùng tệp Excel");
                    }
                    matchedStudent = rosterByCode.get(normCode);
                    if (matchedStudent == null) {
                        rowErrors.add("Học sinh mã '" + rawCode + "' không thuộc lớp " + gb.className());
                    }
                }

                Map<String, StudentCellDto> existingByAssessmentAttempt = new HashMap<>();
                if (matchedStudent != null) {
                    for (StudentCellDto c : matchedStudent.scores()) {
                        existingByAssessmentAttempt.put(c.assessmentId() + ":" + c.attempt(), c);
                    }
                }

                Map<String, String> displayCells = new LinkedHashMap<>();
                Map<String, ExcelCellMutation> parsedSpecs = new LinkedHashMap<>();
                boolean rowChanged = false;

                for (ExcelScoreSpec spec : scoreSpecs) {
                    String rawVal = ExcelStyleKit.readCellString(row.getCell(scoreColIdx.get(spec.headerLabel())), evaluator).trim();
                    displayCells.put(spec.headerLabel(), rawVal);
                    ExcelCellMutation mut = parseSingleCell(spec, rawVal, commentMode, rowErrors);
                    if (mut != null) {
                        parsedSpecs.put(spec.headerLabel(), mut);
                    }
                }

                // Kiểm tra quy tắc thi bù L2: chỉ cho phép khi L1 tương ứng là V (P)
                for (ExcelScoreSpec spec : scoreSpecs) {
                    if (spec.isPeriodicMakeup()) {
                        ExcelCellMutation l2 = parsedSpecs.get(spec.headerLabel());
                        ExcelCellMutation l1 = parsedSpecs.get(spec.l1HeaderLabel());
                        if (l2 != null && !l2.clearCell()) {
                            boolean l1Excused = l1 != null && !l1.clearCell() && "EXCUSED".equals(l1.absenceType());
                            if (!l1Excused) {
                                rowErrors.add("Cột " + spec.headerLabel()
                                        + ": chỉ được nhập điểm thi bù khi " + spec.l1HeaderLabel() + " vắng có phép V (P)");
                            }
                        }
                    }
                }

                if (matchedStudent != null && rowErrors.isEmpty()) {
                    // Đặt xóa L2 lên trước nếu L1 không còn là EXCUSED để đảm bảo thứ tự lưu sạch
                    List<ExcelCellMutation> orderedMutations = new ArrayList<>(scoreSpecs.size());
                    for (ExcelScoreSpec spec : scoreSpecs) {
                        if (spec.isPeriodicMakeup()) {
                            ExcelCellMutation m = parsedSpecs.get(spec.headerLabel());
                            if (m != null && m.clearCell()) {
                                orderedMutations.add(m);
                            }
                        }
                    }
                    for (ExcelScoreSpec spec : scoreSpecs) {
                        ExcelCellMutation m = parsedSpecs.get(spec.headerLabel());
                        if (m == null) continue;
                        if (spec.isPeriodicMakeup() && m.clearCell()) continue;
                        orderedMutations.add(m);
                    }

                    for (ExcelScoreSpec spec : scoreSpecs) {
                        ExcelCellMutation m = parsedSpecs.get(spec.headerLabel());
                        if (m == null) continue;
                        Long aId = assessmentIdByKey.get(spec.columnKey());
                        StudentCellDto existingCell = aId == null ? null : existingByAssessmentAttempt.get(aId + ":" + spec.attempt());
                        if (isCellDifferentFromExisting(existingCell, m)) {
                            rowChanged = true;
                            totalChangedCells++;
                        }
                    }
                    mutationsByStudent.put(matchedStudent.studentId(), orderedMutations);
                }

                boolean rowValid = rowErrors.isEmpty();
                if (rowValid) {
                    validRowCount++;
                } else {
                    errorRowCount++;
                }

                rowDtos.add(new GradebookImportRowDto(
                        excelRowNumber,
                        matchedStudent == null ? null : matchedStudent.studentId(),
                        matchedStudent == null ? rawCode : matchedStudent.studentCode(),
                        matchedStudent == null ? rawName : matchedStudent.fullName(),
                        displayCells,
                        rowValid,
                        rowChanged,
                        rowErrors));
            }

            if (rowDtos.isEmpty()) {
                fileErrors.add("Tệp Excel không có dòng dữ liệu học sinh nào.");
            }

            boolean valid = fileErrors.isEmpty() && errorRowCount == 0 && !rowDtos.isEmpty();
            List<String> columnHeaders = scoreSpecs.stream().map(ExcelScoreSpec::headerLabel).toList();

            GradebookImportPreviewDto preview = new GradebookImportPreviewDto(
                    previewToken,
                    gb.classId(),
                    gb.className(),
                    gb.termId(),
                    gb.subjectId(),
                    gb.subjectName(),
                    gb.evaluationMode(),
                    gb.status(),
                    gb.version(),
                    valid,
                    valid,
                    rowDtos.size(),
                    validRowCount,
                    errorRowCount,
                    totalChangedCells,
                    columnHeaders,
                    fileErrors,
                    rowDtos);
            return new ParsedGradebookImport(preview, mutationsByStudent);
        } catch (AppException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new AppException(HttpStatus.BAD_REQUEST, "INVALID_EXCEL_FILE", "Không thể đọc tệp Excel (.xlsx).");
        }
    }

    private static void checkGradebookSheetMetadata(
            Sheet sheet, FormulaEvaluator evaluator, Tt22GradebookDto gb, List<String> fileErrors) {
        for (int r = 0; r <= Math.min(5, sheet.getLastRowNum()); r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            String text = ExcelStyleKit.readCellString(row.getCell(0), evaluator);
            if (text.isEmpty()) continue;

            Matcher mClass = META_CLASS_ID.matcher(text);
            if (mClass.find()) {
                long fileClassId = Long.parseLong(mClass.group(1));
                if (fileClassId != gb.classId()) {
                    fileErrors.add("Tệp Excel thuộc mã lớp " + fileClassId + ", không khớp lớp đang chọn "
                            + gb.className() + " (mã " + gb.classId() + ").");
                }
            }
            Matcher mTerm = META_TERM_ID.matcher(text);
            if (mTerm.find()) {
                long fileTermId = Long.parseLong(mTerm.group(1));
                if (fileTermId != gb.termId()) {
                    fileErrors.add("Tệp Excel thuộc mã học kỳ " + fileTermId
                            + ", không khớp học kỳ đang chọn (mã " + gb.termId() + ").");
                }
            }
            Matcher mSubj = META_SUBJECT_ID.matcher(text);
            if (mSubj.find()) {
                String fileSubjectId = mSubj.group(1).trim().toUpperCase(Locale.ROOT);
                if (!fileSubjectId.equalsIgnoreCase(gb.subjectId())) {
                    fileErrors.add("Tệp Excel thuộc môn " + fileSubjectId
                            + ", không khớp môn đang chọn " + gb.subjectId() + ".");
                }
            }
        }
    }

    private static ExcelCellMutation parseSingleCell(
            ExcelScoreSpec spec, String rawVal, boolean commentMode, List<String> rowErrors) {
        if (rawVal == null || rawVal.isBlank()) {
            return new ExcelCellMutation(spec.columnKey(), spec.attempt(), true, null, null, "NONE", null);
        }
        String compact = rawVal.trim().toUpperCase(Locale.ROOT).replaceAll("\\s+", "");
        if ("V(P)".equals(compact) || "VP".equals(compact) || "EXCUSED".equals(compact)) {
            return new ExcelCellMutation(spec.columnKey(), spec.attempt(), false, null, null,
                    "EXCUSED", "Nhập từ bảng điểm Excel (có phép)");
        }
        if ("V(K)".equals(compact) || "VK".equals(compact) || "UNEXCUSED".equals(compact)) {
            return new ExcelCellMutation(spec.columnKey(), spec.attempt(), false, null, null,
                    "UNEXCUSED", "Nhập từ bảng điểm Excel (không phép)");
        }

        if (commentMode) {
            if ("Đ".equals(compact) || "D".equals(compact) || "DAT".equals(compact) || "ĐẠT".equals(compact)) {
                return new ExcelCellMutation(spec.columnKey(), spec.attempt(), false, null, "DAT", "NONE", null);
            }
            if ("CĐ".equals(compact) || "CD".equals(compact) || "CHUA_DAT".equals(compact) || "CHƯAĐẠT".equals(compact)) {
                return new ExcelCellMutation(spec.columnKey(), spec.attempt(), false, null, "CHUA_DAT", "NONE", null);
            }
            rowErrors.add("Cột " + spec.headerLabel() + ": giá trị '" + rawVal
                    + "' không hợp lệ (môn nhận xét chỉ nhận Đ, CĐ, V (P) hoặc V (K))");
            return null;
        }

        String normalizedNum = rawVal.trim().replace(',', '.');
        BigDecimal bd;
        try {
            bd = new BigDecimal(normalizedNum).stripTrailingZeros();
        } catch (NumberFormatException ex) {
            rowErrors.add("Cột " + spec.headerLabel() + ": giá trị '" + rawVal
                    + "' không phải số hợp lệ hoặc mã vắng V (P)/V (K)");
            return null;
        }
        if (bd.compareTo(BigDecimal.ZERO) < 0 || bd.compareTo(BigDecimal.TEN) > 0) {
            rowErrors.add("Cột " + spec.headerLabel() + ": điểm " + rawVal + " nằm ngoài khoảng 0–10");
            return null;
        }
        if (bd.scale() > 1) {
            rowErrors.add("Cột " + spec.headerLabel() + ": điểm " + rawVal + " vượt quá 1 chữ số thập phân");
            return null;
        }
        return new ExcelCellMutation(
                spec.columnKey(), spec.attempt(), false, bd.setScale(1, RoundingMode.HALF_UP), null, "NONE", null);
    }

    private static boolean isCellDifferentFromExisting(StudentCellDto existing, ExcelCellMutation mut) {
        if (mut.clearCell()) {
            return existing != null;
        }
        if (existing == null) {
            return true;
        }
        String curAbs = existing.absenceType() == null ? "NONE" : existing.absenceType();
        String nextAbs = mut.absenceType() == null ? "NONE" : mut.absenceType();
        if (!Objects.equals(curAbs, nextAbs)) {
            return true;
        }
        if (!"NONE".equals(nextAbs)) {
            return false;
        }
        boolean sameScore = (existing.value() == null && mut.value() == null)
                || (existing.value() != null && mut.value() != null && existing.value().compareTo(mut.value()) == 0);
        return !sameScore || !Objects.equals(existing.commentValue(), mut.commentValue());
    }

    private static List<ExcelScoreSpec> buildExcelScoreSpecs(List<ColumnDto> columns) {
        List<ExcelScoreSpec> specs = new ArrayList<>();
        for (ColumnDto c : columns) {
            if ("TX".equals(c.kind())) {
                String label = c.studyTopic() ? "CĐ" : c.key();
                specs.add(new ExcelScoreSpec(label, c.key(), 1, false, null));
            } else if ("MIDTERM".equals(c.kind())) {
                specs.add(new ExcelScoreSpec("GK (L1)", c.key(), 1, false, null));
                specs.add(new ExcelScoreSpec("GK (L2)", c.key(), 2, true, "GK (L1)"));
            } else if ("FINAL".equals(c.kind())) {
                specs.add(new ExcelScoreSpec("CK (L1)", c.key(), 1, false, null));
                specs.add(new ExcelScoreSpec("CK (L2)", c.key(), 2, true, "CK (L1)"));
            }
        }
        return specs;
    }

    private static Integer findScoreColumnIndex(Map<String, Integer> colIndexByNormHeader, ExcelScoreSpec spec) {
        Integer exact = colIndexByNormHeader.get(normalizeHeader(spec.headerLabel()));
        if (exact != null) return exact;
        if ("CĐ".equals(spec.headerLabel())) {
            Integer alt = colIndexByNormHeader.get(normalizeHeader("CD"));
            if (alt != null) return alt;
        }
        if ("GK (L1)".equals(spec.headerLabel())) {
            return colIndexByNormHeader.get(normalizeHeader("GK"));
        }
        if ("CK (L1)".equals(spec.headerLabel())) {
            return colIndexByNormHeader.get(normalizeHeader("CK"));
        }
        return null;
    }

    private static int findHeaderRowIndex(Sheet sheet, FormulaEvaluator evaluator, String requiredHeader) {
        String target = normalizeHeader(requiredHeader);
        int limit = Math.min(sheet.getLastRowNum(), 20);
        for (int r = 0; r <= limit; r++) {
            Row row = sheet.getRow(r);
            if (row == null) continue;
            for (int c = 0; c < Math.min(row.getLastCellNum(), 30); c++) {
                if (target.equals(normalizeHeader(ExcelStyleKit.readCellString(row.getCell(c), evaluator)))) {
                    return r;
                }
            }
        }
        return -1;
    }

    private static String normalizeHeader(String h) {
        if (h == null) return "";
        return h.trim().toUpperCase(Locale.ROOT)
                .replace('Đ', 'D')
                .replaceAll("\\s+", " ");
    }

    // --- 2.5 Export Class Summary (HK1 / HK2 / YEAR) ---

    public ResponseEntity<byte[]> exportClassResults(Long classId, String scopeRaw, Long termId, UserPrincipal p) {
        ClassEntity schoolClass = required(classes.findById(classId));
        List<Term> yearTerms = terms.findByAcademicYearIdOrderByTermNumberAsc(schoolClass.getAcademicYear().getId());

        String normalizedScope = scopeRaw == null || scopeRaw.isBlank() ? null : scopeRaw.trim().toUpperCase(Locale.ROOT);
        if (normalizedScope == null) {
            if (termId != null) {
                Term t = required(terms.findById(termId));
                normalizedScope = "HK" + t.getTermNumber();
            } else {
                normalizedScope = "YEAR";
            }
        }

        if ("YEAR".equals(normalizedScope) || "CA_NAM".equals(normalizedScope) || "ANNUAL".equals(normalizedScope)) {
            ClassAnnualExportDto annual = tt22.getClassAnnualResultsForExport(classId, p);
            return renderAnnualClassSummary(annual);
        }

        int targetTermNumber = switch (normalizedScope) {
            case "HK1", "1", "TERM1" -> 1;
            case "HK2", "2", "TERM2" -> 2;
            default -> throw invalid("Tham số scope không hợp lệ (chỉ nhận HK1, HK2 hoặc YEAR).");
        };

        Term resolvedTerm = termId != null
                ? required(terms.findById(termId))
                : yearTerms.stream().filter(t -> t.getTermNumber() == targetTermNumber).findFirst()
                        .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "TERM_NOT_FOUND",
                                "Không tìm thấy học kỳ " + targetTermNumber + " của lớp."));
        ClassResultsDto termResults = tt22.getClassResults(classId, resolvedTerm.getId(), p);
        String homeroomName = schoolClass.getHomeroomTeacher() != null
                ? schoolClass.getHomeroomTeacher().getFullName() : "Chưa phân công";
        return renderTermClassSummary(termResults, homeroomName);
    }

    private ResponseEntity<byte[]> renderTermClassSummary(ClassResultsDto dto, String homeroomName) {
        List<ClassSubjectSummaryDto> subjectCols = dto.students().isEmpty()
                ? List.of() : dto.students().getFirst().subjects();

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);
            Sheet sheet = wb.createSheet("Tong ket HK" + dto.termNumber());

            ExcelStyleKit.setText(sheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
            ExcelStyleKit.setText(sheet.createRow(1), 0,
                    "BẢNG TỔNG KẾT KẾT QUẢ HỌC TẬP VÀ RÈN LUYỆN — LỚP " + dto.className()
                            + " — HK" + dto.termNumber() + " (" + dto.academicYearName() + ")",
                    styles.titleHeader());
            ExcelStyleKit.setText(sheet.createRow(2), 0,
                    "Giáo viên chủ nhiệm: " + homeroomName + " | Sĩ số: " + dto.students().size() + " học sinh",
                    styles.metaText());

            Row header = sheet.createRow(4);
            header.setHeightInPoints(28f);
            int col = 0;
            ExcelStyleKit.setText(header, col++, "STT", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Mã HS", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Họ và tên", styles.tableHeader());
            for (ClassSubjectSummaryDto sub : subjectCols) {
                ExcelStyleKit.setText(header, col++, sub.subjectName(), styles.tableHeader());
            }
            ExcelStyleKit.setText(header, col++, "Mức học tập", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Mức rèn luyện", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Danh hiệu", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Nghỉ có phép", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Nghỉ không phép", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Tổng buổi nghỉ", styles.tableHeader());
            ExcelStyleKit.setText(header, col, "Nhận xét GVCN", styles.tableHeader());

            int rIdx = 5;
            int stt = 1;
            for (ClassStudentResultDto st : dto.students()) {
                Row row = sheet.createRow(rIdx++);
                int c = 0;
                ExcelStyleKit.setInt(row, c++, stt++, styles.integerCell());
                ExcelStyleKit.setText(row, c++, st.studentCode(), styles.centerText());
                ExcelStyleKit.setText(row, c++, st.fullName(), styles.leftText());

                for (ClassSubjectSummaryDto sub : st.subjects()) {
                    if ("COMMENT".equals(sub.evaluationMode())) {
                        ExcelStyleKit.setText(row, c++, formatCommentLong(sub.commentValue()), styles.centerText());
                    } else if (sub.average() != null) {
                        ExcelStyleKit.setDecimal(row, c++, sub.average(), styles.numberOneDec());
                    } else {
                        ExcelStyleKit.setText(row, c++, "", styles.centerText());
                    }
                }
                ExcelStyleKit.setText(row, c++, formatLevel(st.learningResult()), styles.centerText());
                ExcelStyleKit.setText(row, c++, formatLevel(st.conductResult()), styles.centerText());
                ExcelStyleKit.setText(row, c++, formatAward(st.title()), styles.centerText());
                int exc = st.excusedAbsences() == null ? 0 : st.excusedAbsences();
                int unexc = st.unexcusedAbsences() == null ? 0 : st.unexcusedAbsences();
                ExcelStyleKit.setInt(row, c++, exc, styles.integerCell());
                ExcelStyleKit.setInt(row, c++, unexc, styles.integerCell());
                ExcelStyleKit.setInt(row, c++, exc + unexc, styles.integerCell());
                ExcelStyleKit.setText(row, c, st.homeroomComment(), styles.leftText());
            }

            sizeSummarySheetColumns(sheet, subjectCols.size(), false);
            return ExcelStyleKit.toXlsxResponse(wb, "tong-ket-lop-" + dto.className() + "-hk" + dto.termNumber());
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể xuất bảng tổng kết học kỳ.");
        }
    }

    private ResponseEntity<byte[]> renderAnnualClassSummary(ClassAnnualExportDto dto) {
        List<ClassSubjectSummaryDto> subjectCols = dto.students().isEmpty()
                ? List.of() : dto.students().getFirst().subjects();

        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Styles styles = ExcelStyleKit.createStyles(wb);
            Sheet sheet = wb.createSheet("Tong ket ca nam");

            ExcelStyleKit.setText(sheet.createRow(0), 0, "TRƯỜNG THPT PHAN VĂN HỚN", styles.schoolHeader());
            ExcelStyleKit.setText(sheet.createRow(1), 0,
                    "BẢNG TỔNG KẾT CẢ NĂM HỌC " + dto.academicYearName() + " — LỚP " + dto.className(),
                    styles.titleHeader());
            ExcelStyleKit.setText(sheet.createRow(2), 0,
                    "Giáo viên chủ nhiệm: " + dto.homeroomTeacherName() + " | Sĩ số: " + dto.students().size() + " học sinh",
                    styles.metaText());

            Row header = sheet.createRow(4);
            header.setHeightInPoints(28f);
            int col = 0;
            ExcelStyleKit.setText(header, col++, "STT", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Mã HS", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Họ và tên", styles.tableHeader());
            for (ClassSubjectSummaryDto sub : subjectCols) {
                ExcelStyleKit.setText(header, col++, sub.subjectName(), styles.tableHeader());
            }
            ExcelStyleKit.setText(header, col++, "Mức học tập", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Mức rèn luyện", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Danh hiệu", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Nghỉ có phép", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Nghỉ không phép", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Tổng buổi nghỉ", styles.tableHeader());
            ExcelStyleKit.setText(header, col++, "Kết quả xét lên lớp", styles.tableHeader());
            ExcelStyleKit.setText(header, col, "Nhận xét GVCN", styles.tableHeader());

            int rIdx = 5;
            int stt = 1;
            for (ClassAnnualStudentExportRow st : dto.students()) {
                Row row = sheet.createRow(rIdx++);
                int c = 0;
                ExcelStyleKit.setInt(row, c++, stt++, styles.integerCell());
                ExcelStyleKit.setText(row, c++, st.studentCode(), styles.centerText());
                ExcelStyleKit.setText(row, c++, st.fullName(), styles.leftText());

                for (ClassSubjectSummaryDto sub : st.subjects()) {
                    if ("COMMENT".equals(sub.evaluationMode())) {
                        ExcelStyleKit.setText(row, c++, formatCommentLong(sub.commentValue()), styles.centerText());
                    } else if (sub.average() != null) {
                        ExcelStyleKit.setDecimal(row, c++, sub.average(), styles.numberOneDec());
                    } else {
                        ExcelStyleKit.setText(row, c++, "", styles.centerText());
                    }
                }
                ExcelStyleKit.setText(row, c++, formatLevel(st.learningResult()), styles.centerText());
                ExcelStyleKit.setText(row, c++, formatLevel(st.conductResult()), styles.centerText());
                ExcelStyleKit.setText(row, c++, formatAward(st.title()), styles.centerText());
                ExcelStyleKit.setInt(row, c++, st.excusedAbsences(), styles.integerCell());
                ExcelStyleKit.setInt(row, c++, st.unexcusedAbsences(), styles.integerCell());
                ExcelStyleKit.setInt(row, c++, st.excusedAbsences() + st.unexcusedAbsences(), styles.integerCell());
                ExcelStyleKit.setText(row, c++, formatPromotion(st.promotionStatus()), styles.centerText());
                ExcelStyleKit.setText(row, c, st.homeroomComment(), styles.leftText());
            }

            sizeSummarySheetColumns(sheet, subjectCols.size(), true);
            return ExcelStyleKit.toXlsxResponse(wb, "tong-ket-lop-" + dto.className() + "-ca-nam");
        } catch (IOException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "EXCEL_EXPORT_FAILED", "Không thể xuất bảng tổng kết cả năm.");
        }
    }

    private static void sizeSummarySheetColumns(Sheet sheet, int subjectCount, boolean includePromotion) {
        sheet.setColumnWidth(0, 6 * 256);
        sheet.setColumnWidth(1, 15 * 256);
        sheet.setColumnWidth(2, 27 * 256);
        for (int i = 0; i < subjectCount; i++) {
            sheet.setColumnWidth(3 + i, 12 * 256);
        }
        int base = 3 + subjectCount;
        sheet.setColumnWidth(base, 14 * 256);
        sheet.setColumnWidth(base + 1, 14 * 256);
        sheet.setColumnWidth(base + 2, 20 * 256);
        sheet.setColumnWidth(base + 3, 13 * 256);
        sheet.setColumnWidth(base + 4, 15 * 256);
        sheet.setColumnWidth(base + 5, 14 * 256);
        if (includePromotion) {
            sheet.setColumnWidth(base + 6, 26 * 256);
            sheet.setColumnWidth(base + 7, 34 * 256);
        } else {
            sheet.setColumnWidth(base + 6, 34 * 256);
        }
    }

    private String lookupAssignedTeacherName(Long classId, String subjectId, Long termId) {
        List<String> names = jdbc.queryForList("""
                SELECT u.full_name
                FROM teaching_assignments a
                JOIN users u ON u.id = a.teacher_id
                WHERE a.class_id = ? AND a.subject_id = ? AND (a.term_id = ? OR a.term_id IS NULL)
                ORDER BY (a.term_id IS NOT NULL) DESC, a.id DESC
                LIMIT 1
                """, String.class, classId, subjectId, termId);
        return names.isEmpty() || names.getFirst() == null ? "Chưa phân công" : names.getFirst();
    }

    private static String formatCommentLong(String cv) {
        if ("DAT".equals(cv)) return "Đạt";
        if ("CHUA_DAT".equals(cv)) return "Chưa đạt";
        return "";
    }

    private static String formatLevel(String lv) {
        if (lv == null) return "";
        return switch (lv) {
            case "TOT" -> "Tốt";
            case "KHA" -> "Khá";
            case "DAT" -> "Đạt";
            case "CHUA_DAT" -> "Chưa đạt";
            default -> lv;
        };
    }

    private static String formatAward(String title) {
        if (title == null) return "—";
        return switch (title) {
            case "HS_XUAT_SAC" -> "Học sinh Xuất sắc";
            case "HS_GIOI" -> "Học sinh Giỏi";
            default -> title;
        };
    }

    private static String formatPromotion(String promo) {
        if (promo == null) return "";
        return switch (promo) {
            case "LEN_LOP" -> "Được lên lớp";
            case "REN_LUYEN_HE" -> "Rèn luyện trong hè";
            case "KIEM_TRA_LAI" -> "Kiểm tra, đánh giá lại trong hè";
            case "REN_LUYEN_HE_VA_KIEM_TRA_LAI" -> "Rèn luyện và kiểm tra lại trong hè";
            case "O_LAI" -> "Không được lên lớp";
            default -> promo;
        };
    }
}
