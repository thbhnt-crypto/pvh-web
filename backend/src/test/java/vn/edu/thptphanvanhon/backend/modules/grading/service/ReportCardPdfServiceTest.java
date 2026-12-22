package vn.edu.thptphanvanhon.backend.modules.grading.service;

import com.lowagie.text.pdf.PdfReader;
import org.junit.jupiter.api.Test;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.AcademicYear;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Term;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.Tt22GradingDtos.*;
import vn.edu.thptphanvanhon.backend.modules.grading.service.ReportCardPdfService.CommentBreakdown;
import vn.edu.thptphanvanhon.backend.modules.grading.service.ReportCardPdfService.ReportCardPageData;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ReportCardPdfServiceTest {

    private final ReportCardPdfService pdfService = new ReportCardPdfService(null, null, null, null, null, null);

    private ReportCardPageData samplePage(String code, String fullName) {
        AcademicYear year = AcademicYear.builder()
                .id(1L).name("2026–2027")
                .startDate(LocalDate.of(2026, 9, 5))
                .endDate(LocalDate.of(2027, 5, 31))
                .build();
        Term term = Term.builder()
                .id(1L).academicYear(year).name("HK1 2026–2027").termNumber(1)
                .startDate(LocalDate.of(2026, 9, 5))
                .endDate(LocalDate.of(2027, 1, 15))
                .build();

        TranscriptStudentInfoDto student = new TranscriptStudentInfoDto(
                10L, code, "7926000010", fullName, LocalDate.of(2011, 3, 14));

        List<TranscriptSubjectDto> subjects = List.of(
                new TranscriptSubjectDto("TOAN", "Toán", "SCORE", List.of(
                        new SubjectTermEntryDto(1L, 1, new BigDecimal("8.8"), null, true, true,
                                List.of(new BigDecimal("10"), new BigDecimal("10")), new BigDecimal("7.5"), new BigDecimal("8.5"))
                ), new SubjectResultValueDto(null, null, false)),
                new TranscriptSubjectDto("NGU_VAN", "Ngữ văn", "SCORE", List.of(
                        new SubjectTermEntryDto(1L, 1, new BigDecimal("9.2"), null, true, true,
                                List.of(new BigDecimal("10"), new BigDecimal("9.0")), new BigDecimal("8.8"), new BigDecimal("9.5"))
                ), new SubjectResultValueDto(null, null, false)),
                new TranscriptSubjectDto("GDTC", "Giáo dục thể chất", "COMMENT", List.of(
                        new SubjectTermEntryDto(1L, 1, null, "DAT", true, true, List.of(), null, null)
                ), new SubjectResultValueDto(null, null, false))
        );

        TermSummaryDto termSummary = new TermSummaryDto(
                1L, 1, "TOT", "TOT", "HS_XUAT_SAC", 0, 0,
                "Chấp hành tốt nội quy trường lớp.", 1L, null);

        TranscriptYearDto yearDto = new TranscriptYearDto(
                1L, "2026–2027", 1L, "10A1", 10, subjects, List.of(termSummary),
                null, new SignoffDto(1, "UNSIGNED", null, null, null),
                new TranscriptPermissionsDto(false, true));

        return new ReportCardPageData(
                student, yearDto, term, "Nguyễn Thị Kim Dung",
                Map.of("GDTC", new CommentBreakdown("Đ", "Đ", "Đ")),
                LocalDate.of(2026, 12, 5));
    }

    @Test
    void rendersSingleStudentAndMultiStudentClassPdfCleanly() throws Exception {
        byte[] singleBytes = pdfService.renderPdfBytes(List.of(samplePage("HS26-001", "Nguyễn Gia Bảo")));
        assertTrue(singleBytes.length > 1000);
        assertEquals("%PDF-", new String(singleBytes, 0, 5, StandardCharsets.US_ASCII));
        try (PdfReader reader = new PdfReader(singleBytes)) {
            assertEquals(1, reader.getNumberOfPages());
        }

        byte[] batchBytes = pdfService.renderPdfBytes(List.of(
                samplePage("HS26-001", "Nguyễn Gia Bảo"),
                samplePage("HS26-002", "Lê Ngọc Anh")
        ));
        try (PdfReader reader = new PdfReader(batchBytes)) {
            assertEquals(2, reader.getNumberOfPages());
        }
    }
}
