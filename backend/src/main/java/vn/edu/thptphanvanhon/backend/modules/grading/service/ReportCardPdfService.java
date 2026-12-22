package vn.edu.thptphanvanhon.backend.modules.grading.service;

import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.BaseFont;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.ClassEntity;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Term;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.ClassEntityRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.TermRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.Tt22GradingDtos.*;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.required;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReportCardPdfService {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter VN_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final Color HEADER_BG = new Color(243, 244, 246);
    private static final Color BORDER_COLOR = new Color(55, 65, 81);
    private static final Color SUBTLE_TEXT = new Color(75, 85, 99);

    private final Tt22GradingService tt22;
    private final TermRepository terms;
    private final ClassEntityRepository classes;
    private final AcademicAccess access;
    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public record CommentBreakdown(String txText, String gkText, String ckText) {}

    public record ReportCardPageData(
            TranscriptStudentInfoDto student,
            TranscriptYearDto year,
            Term term,
            String homeroomTeacherName,
            Map<String, CommentBreakdown> commentBreakdowns,
            LocalDate printedDate
    ) {}

    @Transactional
    public ResponseEntity<byte[]> exportStudentReportCard(Long studentId, Long termId, UserPrincipal p) {
        Term term = resolveTerm(termId, null);
        Long academicYearId = term.getAcademicYear().getId();
        TranscriptDto transcript = tt22.getTranscript(studentId, academicYearId, p);
        if (transcript.years().isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "REPORT_CARD_NOT_FOUND",
                    "Chưa có dữ liệu học tập của học sinh trong học kỳ này");
        }
        TranscriptYearDto yearDto = transcript.years().getFirst();
        boolean publishedOnly = access.personalStudents(p).contains(studentId)
                && !access.schoolReader(p)
                && !access.homeroom(p, yearDto.classId());

        String homeroomName = lookupHomeroomTeacherName(yearDto.classId());
        Map<String, CommentBreakdown> commentBreakdowns = loadCommentBreakdowns(
                studentId, yearDto.classId(), term.getId(), publishedOnly);

        byte[] pdf = renderPdfBytes(List.of(new ReportCardPageData(
                transcript.student(), yearDto, term, homeroomName, commentBreakdowns, LocalDate.now(VN_ZONE))));

        audit.record(p.getId().toString(), "USER", "REPORT_CARD_PDF_EXPORTED", "REPORT_CARD",
                studentId + ":" + term.getId(), null, null, null, "SUCCESS");

        String safeCode = sanitizeFileToken(transcript.student().studentCode(), "HS-" + studentId);
        String filename = "Phieu-bao-diem-" + safeCode + "-HK" + term.getTermNumber() + ".pdf";
        return pdfResponse(pdf, filename);
    }

    @Transactional
    public ResponseEntity<byte[]> exportClassReportCards(Long classId, Long termId, UserPrincipal p) {
        ClassEntity schoolClass = required(classes.findById(classId));
        if (!access.schoolReader(p) && !access.homeroom(p, classId)) {
            AcademicAccess.denied();
        }
        Term term = resolveTerm(termId, schoolClass.getAcademicYear().getId());
        if (!term.getAcademicYear().getId().equals(schoolClass.getAcademicYear().getId())) {
            throw invalid("Học kỳ không thuộc năm học của lớp đang chọn");
        }

        List<Long> studentIds = jdbc.query("""
                SELECT e.student_id
                FROM enrollments e
                JOIN students s ON s.id = e.student_id
                WHERE e.class_id = ? AND e.status IN ('STUDYING', 'GRADUATED')
                ORDER BY s.student_code ASC, e.student_id ASC
                """, (rs, i) -> rs.getLong(1), classId);

        if (studentIds.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "NO_STUDENTS_IN_CLASS",
                    "Lớp chưa có học sinh để xuất phiếu báo điểm");
        }

        String homeroomName = schoolClass.getHomeroomTeacher() != null
                ? schoolClass.getHomeroomTeacher().getFullName() : null;
        LocalDate today = LocalDate.now(VN_ZONE);

        List<ReportCardPageData> pages = new ArrayList<>(studentIds.size());
        for (Long studentId : studentIds) {
            TranscriptDto transcript = tt22.getTranscript(studentId, schoolClass.getAcademicYear().getId(), p);
            if (transcript.years().isEmpty()) {
                continue;
            }
            TranscriptYearDto yearDto = transcript.years().getFirst();
            Map<String, CommentBreakdown> commentBreakdowns = loadCommentBreakdowns(
                    studentId, classId, term.getId(), false);
            pages.add(new ReportCardPageData(
                    transcript.student(), yearDto, term, homeroomName, commentBreakdowns, today));
        }

        if (pages.isEmpty()) {
            throw new AppException(HttpStatus.NOT_FOUND, "REPORT_CARD_NOT_FOUND",
                    "Chưa có dữ liệu phiếu báo điểm cho lớp này");
        }

        byte[] pdf = renderPdfBytes(pages);

        audit.record(p.getId().toString(), "USER", "CLASS_REPORT_CARDS_PDF_EXPORTED", "REPORT_CARD",
                classId + ":" + term.getId(), null, null, "{\"count\":" + pages.size() + "}", "SUCCESS");

        String safeClass = sanitizeFileToken(schoolClass.getName(), "Lop-" + classId);
        String filename = "Phieu-bao-diem-lop-" + safeClass + "-HK" + term.getTermNumber() + ".pdf";
        return pdfResponse(pdf, filename);
    }

    public byte[] renderPdfBytes(List<ReportCardPageData> pages) {
        PdfFontPack fonts = loadVietnameseSerifFonts();
        ByteArrayOutputStream out = new ByteArrayOutputStream(16384);
        Document doc = new Document(PageSize.A4, 36f, 36f, 30f, 28f);
        try {
            PdfWriter.getInstance(doc, out);
            doc.open();
            for (int i = 0; i < pages.size(); i++) {
                if (i > 0) {
                    doc.newPage();
                }
                renderSingleReportCard(doc, pages.get(i), fonts);
            }
            doc.close();
            return out.toByteArray();
        } catch (DocumentException ex) {
            throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "PDF_RENDER_FAILED",
                    "Không thể tạo tệp PDF phiếu báo điểm");
        }
    }

    private void renderSingleReportCard(Document doc, ReportCardPageData data, PdfFontPack fonts) throws DocumentException {
        Term term = data.term();
        TranscriptStudentInfoDto st = data.student();
        TranscriptYearDto year = data.year();
        TermSummaryDto termSummary = year.terms().stream()
                .filter(t -> t.termNumber() == term.getTermNumber())
                .findFirst().orElse(null);

        // 1. School & report title header (matching reference layout)
        Paragraph deptLine = new Paragraph("SỞ GIÁO DỤC VÀ ĐÀO TẠO TP. HỒ CHÍ MINH", fonts.regular11);
        deptLine.setAlignment(Element.ALIGN_CENTER);
        deptLine.setSpacingAfter(2f);
        doc.add(deptLine);

        Paragraph schoolLine = new Paragraph("TRƯỜNG THPT PHAN VĂN HỚN", fonts.bold11);
        schoolLine.setAlignment(Element.ALIGN_CENTER);
        schoolLine.setSpacingAfter(6f);
        doc.add(schoolLine);

        String termRoman = term.getTermNumber() == 2 ? "HỌC KỲ II" : "HỌC KỲ I";
        Paragraph titleLine = new Paragraph("PHIẾU BÁO ĐIỂM " + termRoman, fonts.bold13);
        titleLine.setAlignment(Element.ALIGN_CENTER);
        titleLine.setSpacingAfter(3f);
        doc.add(titleLine);

        String dateRange = (term.getStartDate() != null && term.getEndDate() != null)
                ? "Từ ngày " + VN_DATE.format(term.getStartDate()) + " đến ngày " + VN_DATE.format(term.getEndDate())
                  + " — Năm học " + safe(year.academicYearName())
                : "Năm học " + safe(year.academicYearName());
        Paragraph rangeLine = new Paragraph(dateRange, fonts.boldItalic10);
        rangeLine.setAlignment(Element.ALIGN_CENTER);
        rangeLine.setSpacingAfter(10f);
        doc.add(rangeLine);

        // 2. Student info block
        PdfPTable infoTable = new PdfPTable(new float[]{68f, 32f});
        infoTable.setWidthPercentage(100f);
        infoTable.setSpacingAfter(6f);

        infoTable.addCell(borderlessCell(labelValue("Học sinh: ", safe(st.fullName()), fonts), Element.ALIGN_LEFT, 2f));
        infoTable.addCell(borderlessCell(labelValue("Lớp: ", safe(year.className()), fonts), Element.ALIGN_RIGHT, 2f));

        String idLabel = (st.moetStudentId() != null && !st.moetStudentId().isBlank())
                ? "Mã định danh Bộ GD&ĐT: " : "Mã học sinh: ";
        String idVal = (st.moetStudentId() != null && !st.moetStudentId().isBlank())
                ? st.moetStudentId() : safe(st.studentCode());
        infoTable.addCell(borderlessCell(labelValue(idLabel, idVal, fonts), Element.ALIGN_LEFT, 2f));
        String rightMeta = (st.moetStudentId() != null && !st.moetStudentId().isBlank() && st.studentCode() != null)
                ? st.studentCode() : "";
        infoTable.addCell(borderlessCell(
                rightMeta.isEmpty() ? new Phrase("") : labelValue("Mã HS: ", rightMeta, fonts),
                Element.ALIGN_RIGHT, 2f));
        doc.add(infoTable);

        // 3. Main 6-column score table
        List<TranscriptSubjectDto> visibleSubjects = year.subjects().stream()
                .filter(s -> !"CHUYEN_DE".equals(s.subjectId()))
                .toList();

        PdfPTable table = new PdfPTable(new float[]{24f, 19f, 9.5f, 9.5f, 11f, 27f});
        table.setWidthPercentage(100f);
        table.setSpacingAfter(12f);

        addHeaderCell(table, "Môn", fonts.bold10);
        addHeaderCell(table, "ĐĐGtx", fonts.bold10);
        addHeaderCell(table, "ĐĐGgk", fonts.bold10);
        addHeaderCell(table, "ĐĐGck", fonts.bold10);
        addHeaderCell(table, "ĐTBmhk", fonts.bold10);
        addHeaderCell(table, "Đánh giá", fonts.bold10);

        int subjectCount = Math.max(1, visibleSubjects.size());
        if (visibleSubjects.isEmpty()) {
            table.addCell(bodyCell("Chưa có môn học công bố", fonts.italic10, Element.ALIGN_LEFT));
            table.addCell(bodyCell("", fonts.regular10, Element.ALIGN_CENTER));
            table.addCell(bodyCell("", fonts.regular10, Element.ALIGN_CENTER));
            table.addCell(bodyCell("", fonts.regular10, Element.ALIGN_CENTER));
            table.addCell(bodyCell("", fonts.regular10, Element.ALIGN_CENTER));
            table.addCell(buildEvaluationCell(termSummary, 1, fonts));
        } else {
            for (int i = 0; i < visibleSubjects.size(); i++) {
                TranscriptSubjectDto subj = visibleSubjects.get(i);
                SubjectTermEntryDto entry = subj.terms().stream()
                        .filter(t -> t.termNumber() == term.getTermNumber())
                        .findFirst().orElse(null);

                table.addCell(bodyCell(safe(subj.subjectName()), fonts.regular10, Element.ALIGN_LEFT));

                if ("COMMENT".equals(subj.evaluationMode())) {
                    CommentBreakdown cb = data.commentBreakdowns().get(subj.subjectId());
                    String fallbackGrade = formatCommentShort(entry == null ? null : entry.commentValue());
                    String tx = cb != null && !cb.txText().isEmpty() ? cb.txText() : fallbackGrade;
                    String gk = cb != null && !cb.gkText().isEmpty() ? cb.gkText() : fallbackGrade;
                    String ck = cb != null && !cb.ckText().isEmpty() ? cb.ckText() : "";
                    String avg = fallbackGrade;
                    table.addCell(bodyCell(tx, fonts.regular10, Element.ALIGN_LEFT));
                    table.addCell(bodyCell(gk, fonts.regular10, Element.ALIGN_CENTER));
                    table.addCell(bodyCell(ck, fonts.regular10, Element.ALIGN_CENTER));
                    table.addCell(bodyCell(avg, fonts.bold10, Element.ALIGN_CENTER));
                } else {
                    String tx = formatTxScores(entry);
                    String gk = entry == null ? "" : formatScore(entry.gkScore());
                    String ck = entry == null ? "" : formatScore(entry.ckScore());
                    String avg = entry == null ? "" : formatScore(entry.average());
                    table.addCell(bodyCell(tx, fonts.regular10, Element.ALIGN_LEFT));
                    table.addCell(bodyCell(gk, fonts.regular10, Element.ALIGN_CENTER));
                    table.addCell(bodyCell(ck, fonts.regular10, Element.ALIGN_CENTER));
                    table.addCell(bodyCell(avg, fonts.bold10, Element.ALIGN_CENTER));
                }

                if (i == 0) {
                    table.addCell(buildEvaluationCell(termSummary, subjectCount, fonts));
                }
            }
        }

        // Bottom merged row: Nề nếp / Nhận xét GVCN
        PdfPCell conductLabelCell = bodyCell("Nề nếp", fonts.bold10, Element.ALIGN_LEFT);
        conductLabelCell.setMinimumHeight(34f);
        conductLabelCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        table.addCell(conductLabelCell);

        String homeroomComment = termSummary != null && termSummary.homeroomComment() != null
                ? termSummary.homeroomComment().trim() : "";
        PdfPCell conductCommentCell = bodyCell(homeroomComment, fonts.regular10, Element.ALIGN_LEFT);
        conductCommentCell.setColspan(5);
        conductCommentCell.setMinimumHeight(34f);
        conductCommentCell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        table.addCell(conductCommentCell);

        doc.add(table);

        // 4. Signature footer (2 columns matching screenshot)
        PdfPTable signTable = new PdfPTable(new float[]{48f, 52f});
        signTable.setWidthPercentage(100f);
        signTable.setKeepTogether(true);

        LocalDate d = data.printedDate() != null ? data.printedDate() : LocalDate.now(VN_ZONE);
        String dateLine = String.format("TP. Hồ Chí Minh, ngày %02d tháng %02d năm %d",
                d.getDayOfMonth(), d.getMonthValue(), d.getYear());

        PdfPCell leftSign = new PdfPCell();
        leftSign.setBorder(Rectangle.NO_BORDER);
        leftSign.setHorizontalAlignment(Element.ALIGN_CENTER);
        Paragraph leftSpacer = new Paragraph(" ", fonts.italic10);
        leftSpacer.setAlignment(Element.ALIGN_CENTER);
        leftSpacer.setSpacingAfter(2f);
        leftSign.addElement(leftSpacer);
        Paragraph parentTitle = new Paragraph("Ý kiến và chữ ký của PHHS", fonts.bold10);
        parentTitle.setAlignment(Element.ALIGN_CENTER);
        leftSign.addElement(parentTitle);
        signTable.addCell(leftSign);

        PdfPCell rightSign = new PdfPCell();
        rightSign.setBorder(Rectangle.NO_BORDER);
        rightSign.setHorizontalAlignment(Element.ALIGN_CENTER);
        Paragraph dateP = new Paragraph(dateLine, fonts.italic10);
        dateP.setAlignment(Element.ALIGN_CENTER);
        dateP.setSpacingAfter(2f);
        rightSign.addElement(dateP);
        Paragraph teacherTitle = new Paragraph("Nhận xét của GVCN và chữ ký", fonts.bold10);
        teacherTitle.setAlignment(Element.ALIGN_CENTER);
        teacherTitle.setSpacingAfter(2f);
        rightSign.addElement(teacherTitle);
        Paragraph signHint = new Paragraph("(Ký và ghi rõ họ tên)", fonts.italic9);
        signHint.setAlignment(Element.ALIGN_CENTER);
        signHint.setSpacingAfter(34f);
        rightSign.addElement(signHint);
        if (data.homeroomTeacherName() != null && !data.homeroomTeacherName().isBlank()) {
            Paragraph teacherName = new Paragraph(data.homeroomTeacherName(), fonts.bold10);
            teacherName.setAlignment(Element.ALIGN_CENTER);
            rightSign.addElement(teacherName);
        }
        signTable.addCell(rightSign);

        doc.add(signTable);
    }

    private PdfPCell buildEvaluationCell(TermSummaryDto summary, int rowspan, PdfFontPack fonts) {
        PdfPCell cell = new PdfPCell();
        cell.setRowspan(rowspan);
        cell.setVerticalAlignment(Element.ALIGN_TOP);
        cell.setHorizontalAlignment(Element.ALIGN_LEFT);
        cell.setPaddingTop(6f);
        cell.setPaddingBottom(6f);
        cell.setPaddingLeft(6f);
        cell.setPaddingRight(5f);
        cell.setBorderColor(BORDER_COLOR);
        cell.setBorderWidth(0.6f);

        int cp = summary != null && summary.excusedAbsences() != null ? summary.excusedAbsences() : 0;
        int kp = summary != null && summary.unexcusedAbsences() != null ? summary.unexcusedAbsences() : 0;
        String kqrl = formatLevelShort(summary == null ? null : summary.conductResult());
        String kqht = formatLevelShort(summary == null ? null : summary.learningResult());
        String award = formatAwardLabel(summary == null ? null : summary.title());

        addEvalLine(cell, "- Nghỉ CP: " + cp, fonts.regular10, 4f);
        addEvalLine(cell, "- Nghỉ KP: " + kp, fonts.regular10, 10f);
        addEvalLine(cell, "- KQRL: " + kqrl, fonts.regular10, 4f);
        addEvalLine(cell, "- KQHT: " + kqht, fonts.regular10, award.isEmpty() ? 4f : 8f);
        if (!award.isEmpty()) {
            addEvalLine(cell, "- Danh hiệu: " + award, fonts.bold10, 4f);
        }
        return cell;
    }

    private void addEvalLine(PdfPCell cell, String text, Font font, float spacingAfter) {
        Paragraph p = new Paragraph(text, font);
        p.setSpacingAfter(spacingAfter);
        p.setLeading(13.5f);
        cell.addElement(p);
    }

    private static Phrase labelValue(String label, String value, PdfFontPack fonts) {
        Phrase p = new Phrase();
        p.add(new Phrase(label, fonts.bold10));
        p.add(new Phrase(value, fonts.regular10));
        return p;
    }

    private static PdfPCell borderlessCell(Phrase phrase, int align, float padBottom) {
        PdfPCell cell = new PdfPCell(phrase);
        cell.setBorder(Rectangle.NO_BORDER);
        cell.setHorizontalAlignment(align);
        cell.setPaddingTop(1f);
        cell.setPaddingBottom(padBottom);
        cell.setPaddingLeft(0f);
        cell.setPaddingRight(0f);
        return cell;
    }

    private static void addHeaderCell(PdfPTable table, String title, Font font) {
        PdfPCell cell = new PdfPCell(new Phrase(title, font));
        cell.setBackgroundColor(HEADER_BG);
        cell.setHorizontalAlignment(Element.ALIGN_CENTER);
        cell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        cell.setPaddingTop(5.5f);
        cell.setPaddingBottom(5.5f);
        cell.setPaddingLeft(4f);
        cell.setPaddingRight(4f);
        cell.setBorderColor(BORDER_COLOR);
        cell.setBorderWidth(0.6f);
        table.addCell(cell);
    }

    private static PdfPCell bodyCell(String text, Font font, int align) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setHorizontalAlignment(align);
        cell.setVerticalAlignment(Element.ALIGN_MIDDLE);
        cell.setPaddingTop(4.5f);
        cell.setPaddingBottom(4.5f);
        cell.setPaddingLeft(5f);
        cell.setPaddingRight(4f);
        cell.setBorderColor(BORDER_COLOR);
        cell.setBorderWidth(0.6f);
        return cell;
    }

    private Term resolveTerm(Long termId, Long fallbackAcademicYearId) {
        if (termId != null) {
            return required(terms.findById(termId));
        }
        if (fallbackAcademicYearId != null) {
            List<Term> yearTerms = terms.findByAcademicYearIdOrderByTermNumberAsc(fallbackAcademicYearId);
            return yearTerms.stream().filter(Term::isCurrent).findFirst()
                    .orElse(yearTerms.isEmpty() ? null : yearTerms.getFirst());
        }
        return required(terms.findByIsCurrentTrue());
    }

    private String lookupHomeroomTeacherName(Long classId) {
        if (classId == null) return null;
        return jdbc.query("""
                SELECT u.full_name
                FROM classes c
                JOIN users u ON u.id = c.homeroom_teacher_id
                WHERE c.id = ?
                """, rs -> rs.next() ? rs.getString(1) : null, classId);
    }

    private Map<String, CommentBreakdown> loadCommentBreakdowns(
            Long studentId, Long classId, Long termId, boolean publishedOnly) {
        Map<String, List<String>> txBySubj = new HashMap<>();
        Map<String, String> gkBySubj = new HashMap<>();
        Map<String, String> ckBySubj = new HashMap<>();

        String sql = """
                SELECT a.subject_id, a.assessment_type, a.ordinal, s.comment_value
                FROM scores s
                JOIN assessments a ON a.id = s.assessment_id
                WHERE s.student_id = ?
                  AND a.class_id = ?
                  AND a.term_id = ?
                  AND s.comment_value IS NOT NULL
                  AND (? = FALSE OR a.is_published = TRUE)
                ORDER BY a.subject_id, a.assessment_type, a.ordinal, s.attempt DESC
                """;
        jdbc.query(sql, rs -> {
            String subId = rs.getString(1);
            String type = rs.getString(2);
            String val = formatCommentShort(rs.getString(4));
            if (val.isEmpty()) return;
            if ("TX".equals(type) || "ORAL".equals(type) || "QUIZ15".equals(type)) {
                txBySubj.computeIfAbsent(subId, k -> new ArrayList<>()).add(val);
            } else if ("MIDTERM".equals(type) || "TEST1".equals(type)) {
                gkBySubj.putIfAbsent(subId, val);
            } else if ("FINAL".equals(type)) {
                ckBySubj.putIfAbsent(subId, val);
            }
        }, studentId, classId, termId, publishedOnly);

        Map<String, CommentBreakdown> result = new LinkedHashMap<>();
        var allSubjects = new java.util.LinkedHashSet<String>();
        allSubjects.addAll(txBySubj.keySet());
        allSubjects.addAll(gkBySubj.keySet());
        allSubjects.addAll(ckBySubj.keySet());
        for (String subId : allSubjects) {
            String tx = String.join("  ", txBySubj.getOrDefault(subId, List.of()));
            result.put(subId, new CommentBreakdown(tx, gkBySubj.getOrDefault(subId, ""), ckBySubj.getOrDefault(subId, "")));
        }
        return result;
    }

    private static String formatTxScores(SubjectTermEntryDto entry) {
        if (entry == null || entry.txScores() == null || entry.txScores().isEmpty()) {
            return "";
        }
        return entry.txScores().stream()
                .filter(v -> v != null)
                .map(ReportCardPdfService::formatScore)
                .collect(Collectors.joining("   "));
    }

    private static String formatScore(BigDecimal value) {
        if (value == null) return "";
        BigDecimal scaled = value.setScale(1, RoundingMode.HALF_UP);
        if (scaled.compareTo(BigDecimal.TEN) == 0) {
            return "10";
        }
        return scaled.toPlainString();
    }

    private static String formatCommentShort(String val) {
        if (val == null) return "";
        return switch (val) {
            case "DAT" -> "Đ";
            case "CHUA_DAT" -> "CĐ";
            default -> "";
        };
    }

    private static String formatLevelShort(String level) {
        if (level == null || level.isBlank()) return "—";
        return switch (level) {
            case "TOT" -> "Tốt (T)";
            case "KHA" -> "Khá (K)";
            case "DAT" -> "Đạt (Đ)";
            case "CHUA_DAT", "CAN_CO_GANG" -> "Chưa đạt (CĐ)";
            default -> level;
        };
    }

    private static String formatAwardLabel(String award) {
        if (award == null || award.isBlank()) return "";
        return switch (award) {
            case "HS_XUAT_SAC" -> "HS Xuất sắc";
            case "HS_GIOI" -> "HS Giỏi";
            default -> award;
        };
    }

    private static String safe(String value) {
        return value == null ? "" : value;
    }

    private static String sanitizeFileToken(String raw, String fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        String cleaned = raw.trim().replaceAll("[^A-Za-z0-9_-]", "-").replaceAll("-{2,}", "-");
        return cleaned.isBlank() ? fallback : cleaned;
    }

    private static ResponseEntity<byte[]> pdfResponse(byte[] bytes, String filename) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(filename, StandardCharsets.UTF_8)
                .build());
        headers.setCacheControl("no-store");
        return ResponseEntity.ok().headers(headers).body(bytes);
    }

    private record PdfFontPack(
            Font regular10,
            Font regular11,
            Font bold10,
            Font bold11,
            Font bold13,
            Font italic9,
            Font italic10,
            Font boldItalic10
    ) {}

    private static PdfFontPack loadVietnameseSerifFonts() {
        BaseFont regular = loadBaseFont(
                "C:\\Windows\\Fonts\\times.ttf",
                "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
                "C:\\Windows\\Fonts\\arial.ttf");
        BaseFont bold = loadBaseFont(
                "C:\\Windows\\Fonts\\timesbd.ttf",
                "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
                "C:\\Windows\\Fonts\\arialbd.ttf");
        BaseFont italic = loadBaseFont(
                "C:\\Windows\\Fonts\\timesi.ttf",
                "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf",
                "C:\\Windows\\Fonts\\ariali.ttf");
        BaseFont boldItalic = loadBaseFont(
                "C:\\Windows\\Fonts\\timesbi.ttf",
                "/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSerif-BoldItalic.ttf",
                "C:\\Windows\\Fonts\\arialbi.ttf");

        if (bold == null) bold = regular;
        if (italic == null) italic = regular;
        if (boldItalic == null) boldItalic = bold;

        if (regular != null) {
            return new PdfFontPack(
                    new Font(regular, 10.5f, Font.NORMAL, Color.BLACK),
                    new Font(regular, 11f, Font.NORMAL, Color.BLACK),
                    new Font(bold, 10.5f, Font.NORMAL, Color.BLACK),
                    new Font(bold, 11.5f, Font.NORMAL, Color.BLACK),
                    new Font(bold, 13f, Font.NORMAL, Color.BLACK),
                    new Font(italic, 9.5f, Font.NORMAL, SUBTLE_TEXT),
                    new Font(italic, 10f, Font.NORMAL, Color.BLACK),
                    new Font(boldItalic, 10.5f, Font.NORMAL, Color.BLACK)
            );
        }
        return new PdfFontPack(
                new Font(Font.TIMES_ROMAN, 10.5f, Font.NORMAL, Color.BLACK),
                new Font(Font.TIMES_ROMAN, 11f, Font.NORMAL, Color.BLACK),
                new Font(Font.TIMES_ROMAN, 10.5f, Font.BOLD, Color.BLACK),
                new Font(Font.TIMES_ROMAN, 11.5f, Font.BOLD, Color.BLACK),
                new Font(Font.TIMES_ROMAN, 13f, Font.BOLD, Color.BLACK),
                new Font(Font.TIMES_ROMAN, 9.5f, Font.ITALIC, SUBTLE_TEXT),
                new Font(Font.TIMES_ROMAN, 10f, Font.ITALIC, Color.BLACK),
                new Font(Font.TIMES_ROMAN, 10.5f, Font.BOLDITALIC, Color.BLACK)
        );
    }

    private static BaseFont loadBaseFont(String... candidates) {
        for (String path : candidates) {
            try {
                if (Files.isRegularFile(Path.of(path))) {
                    return BaseFont.createFont(path, BaseFont.IDENTITY_H, BaseFont.EMBEDDED);
                }
            } catch (DocumentException | IOException ignored) {
                // try next font candidate
            }
        }
        return null;
    }
}
