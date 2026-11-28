package vn.edu.thptphanvanhon.backend.modules.grading.service;

import vn.edu.thptphanvanhon.backend.modules.grading.dto.Tt22GradingDtos.*;

import java.math.BigDecimal;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

public final class TranscriptHtmlRenderer {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TS_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(VN_ZONE);

    private TranscriptHtmlRenderer() {}

    public static String render(TranscriptDto transcript) {
        StringBuilder sb = new StringBuilder(12288);
        var st = transcript.student();
        sb.append("""
                <!DOCTYPE html>
                <html lang="vi">
                <head>
                <meta charset="UTF-8">
                <title>Học bạ THPT - {{TITLE_NAME}}</title>
                <style>
                  @page { size: A4 portrait; margin: 12mm 10mm 14mm 10mm; }
                  * { box-sizing: border-box; }
                  body { font-family: "Times New Roman", Times, serif; font-size: 11pt; line-height: 1.35; color: #111; margin: 0; padding: 14px; background: #fff; }
                  .toolbar { margin-bottom: 14px; padding: 10px 14px; background: #f4f6f9; border: 1px solid #d0d7de; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; font-family: system-ui, sans-serif; font-size: 13px; }
                  .toolbar button { padding: 6px 14px; background: #1677ff; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-weight: 600; }
                  .page { max-width: 194mm; margin: 0 auto 24px auto; page-break-after: always; }
                  .page:last-child { page-break-after: auto; }
                  .header { display: flex; justify-content: space-between; text-align: center; margin-bottom: 10px; }
                  .header-col { width: 48%; }
                  .upper { font-size: 10.5pt; text-transform: uppercase; }
                  .bold { font-weight: bold; }
                  h1 { text-align: center; font-size: 15pt; margin: 8px 0 3px 0; text-transform: uppercase; }
                  .subtitle { text-align: center; font-style: italic; font-size: 10pt; margin-bottom: 10px; }
                  .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; margin-bottom: 10px; font-size: 11pt; }
                  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10pt; }
                  th, td { border: 1px solid #222; padding: 4px 5px; }
                  th { background: #f5f5f5; text-align: center; font-weight: bold; }
                  td.num { text-align: center; }
                  .sign-box { display: flex; justify-content: space-between; margin-top: 14px; text-align: center; font-size: 10.5pt; }
                  .sign-col { width: 45%; }
                  .note { font-size: 9.5pt; font-style: italic; color: #333; margin-top: 8px; }
                  @media print { .toolbar { display: none !important; } body { padding: 0; } .page { max-width: none; margin: 0; } }
                </style>
                </head>
                <body>
                <div class="toolbar">
                  <span>Bản in Học bạ THPT (khổ A4) — dùng hộp thoại In của trình duyệt để lưu PDF.</span>
                  <button type="button" onclick="window.print()">In / Lưu PDF</button>
                </div>
                """.replace("{{TITLE_NAME}}", esc(st.fullName())));

        List<TranscriptYearDto> years = transcript.years();
        if (years.isEmpty()) {
            sb.append("<div class=\"page\"><p>Chưa có dữ liệu năm học trong phạm vi được phép xem.</p></div>");
        }
        for (TranscriptYearDto y : years) {
            sb.append("<div class=\"page\">");
            sb.append("""
                    <div class="header">
                      <div class="header-col">
                        <div class="upper">SỞ GIÁO DỤC VÀ ĐÀO TẠO TP. HỒ CHÍ MINH</div>
                        <div class="upper bold">TRƯỜNG THPT PHAN VĂN HỚN</div>
                      </div>
                      <div class="header-col">
                        <div class="upper bold">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                        <div class="bold">Độc lập - Tự do - Hạnh phúc</div>
                      </div>
                    </div>
                    <h1>HỌC BẠ TRUNG HỌC PHỔ THÔNG</h1>
                    <div class="subtitle">(Áp dụng theo Thông tư 22/2021/TT-BGDĐT — Dữ liệu mô phỏng phục vụ đồ án)</div>
                    """);
            sb.append("<div class=\"meta-grid\">")
                    .append("<div><strong>Họ và tên:</strong> ").append(esc(st.fullName())).append("</div>")
                    .append("<div><strong>Ngày sinh:</strong> ").append(st.dateOfBirth() == null ? "—" : DATE_FMT.format(st.dateOfBirth())).append("</div>")
                    .append("<div><strong>Mã học sinh:</strong> ").append(esc(st.studentCode())).append("</div>")
                    .append("<div><strong>Mã định danh MOET:</strong> ").append(esc(st.moetStudentId() == null ? "—" : st.moetStudentId())).append("</div>")
                    .append("<div><strong>Năm học:</strong> ").append(esc(y.academicYearName())).append("</div>")
                    .append("<div><strong>Lớp:</strong> ").append(esc(y.className())).append(" (Khối ").append(y.grade()).append(")</div>")
                    .append("</div>");

            sb.append("""
                    <table>
                      <thead>
                        <tr>
                          <th rowspan="2" style="width:4%">TT</th>
                          <th rowspan="2" style="width:22%">Môn học / HĐGD</th>
                          <th colspan="4">Học kỳ I</th>
                          <th colspan="4">Học kỳ II</th>
                          <th rowspan="2" style="width:8%">TBm<br>Cả năm</th>
                        </tr>
                        <tr>
                          <th style="width:12%">ĐĐGtx</th>
                          <th style="width:5.5%">GK</th>
                          <th style="width:5.5%">CK</th>
                          <th style="width:6%">TBm</th>
                          <th style="width:12%">ĐĐGtx</th>
                          <th style="width:5.5%">GK</th>
                          <th style="width:5.5%">CK</th>
                          <th style="width:6%">TBm</th>
                        </tr>
                      </thead>
                      <tbody>
                    """);
            int idx = 1;
            for (TranscriptSubjectDto subj : y.subjects()) {
                SubjectTermEntryDto hk1 = subj.terms().stream().filter(t -> t.termNumber() == 1).findFirst().orElse(null);
                SubjectTermEntryDto hk2 = subj.terms().stream().filter(t -> t.termNumber() == 2).findFirst().orElse(null);
                sb.append("<tr>")
                        .append("<td class=\"num\">").append(idx++).append("</td>")
                        .append("<td>").append(esc(subj.subjectName())).append("</td>");
                appendTermColumns(sb, subj.evaluationMode(), hk1);
                appendTermColumns(sb, subj.evaluationMode(), hk2);
                sb.append("<td class=\"num\"><strong>").append(formatSubjectCell(subj.evaluationMode(), subj.year().average(), subj.year().commentValue())).append("</strong></td>")
                        .append("</tr>");
            }
            sb.append("</tbody></table>");

            TermSummaryDto t1 = y.terms().stream().filter(t -> t.termNumber() == 1).findFirst().orElse(null);
            TermSummaryDto t2 = y.terms().stream().filter(t -> t.termNumber() == 2).findFirst().orElse(null);
            AnnualSummaryDto an = y.annual();

            sb.append("""
                    <table>
                      <thead>
                        <tr>
                          <th style="width:20%">Tổng hợp kết quả</th>
                          <th style="width:18%">Kết quả học tập</th>
                          <th style="width:18%">Kết quả rèn luyện</th>
                          <th style="width:20%">Nghỉ học (CP / KP)</th>
                          <th style="width:24%">Danh hiệu / Lên lớp</th>
                        </tr>
                      </thead>
                      <tbody>
                    """);
            sb.append("<tr><td><strong>Học kỳ I</strong></td>")
                    .append("<td class=\"num\">").append(labelLevel(t1 == null ? null : t1.learningResult())).append("</td>")
                    .append("<td class=\"num\">").append(labelLevel(t1 == null ? null : t1.conductResult())).append("</td>")
                    .append("<td class=\"num\">").append(formatAbsences(t1 == null ? null : t1.excusedAbsences(), t1 == null ? null : t1.unexcusedAbsences())).append("</td>")
                    .append("<td class=\"num\">").append(labelAward(t1 == null ? null : t1.title())).append("</td></tr>");
            sb.append("<tr><td><strong>Học kỳ II</strong></td>")
                    .append("<td class=\"num\">").append(labelLevel(t2 == null ? null : t2.learningResult())).append("</td>")
                    .append("<td class=\"num\">").append(labelLevel(t2 == null ? null : t2.conductResult())).append("</td>")
                    .append("<td class=\"num\">").append(formatAbsences(t2 == null ? null : t2.excusedAbsences(), t2 == null ? null : t2.unexcusedAbsences())).append("</td>")
                    .append("<td class=\"num\">").append(labelAward(t2 == null ? null : t2.title())).append("</td></tr>");
            String annualAwardAndPromo = labelAward(an == null ? null : an.title());
            if (an != null && an.promotionStatus() != null) {
                String promo = labelPromotion(an.promotionStatus());
                annualAwardAndPromo = "—".equals(annualAwardAndPromo) ? promo : annualAwardAndPromo + " · " + promo;
            }
            sb.append("<tr><td><strong>Cả năm</strong></td>")
                    .append("<td class=\"num\"><strong>").append(labelLevel(an == null ? null : an.learningResult())).append("</strong></td>")
                    .append("<td class=\"num\"><strong>").append(labelLevel(an == null ? null : an.conductResult())).append("</strong></td>")
                    .append("<td class=\"num\">").append(formatAbsences(an == null ? null : an.excusedAbsences(), an == null ? null : an.unexcusedAbsences())).append("</td>")
                    .append("<td class=\"num\"><strong>").append(esc(annualAwardAndPromo)).append("</strong></td></tr>");
            sb.append("</tbody></table>");

            String comment = an != null && an.homeroomComment() != null ? an.homeroomComment()
                    : (t2 != null && t2.homeroomComment() != null ? t2.homeroomComment()
                    : (t1 != null && t1.homeroomComment() != null ? t1.homeroomComment() : "—"));
            sb.append("<p><strong>Nhận xét của Giáo viên chủ nhiệm:</strong> ").append(esc(comment)).append("</p>");

            SignoffDto sign = y.signoff();
            String signLabel = switch (sign.status()) {
                case "SIGNED" -> "Đã ký duyệt nội bộ (Phiên bản " + sign.revision() + ") — "
                        + esc(sign.signedByName() == null ? "" : sign.signedByName())
                        + (sign.signedAt() == null ? "" : " lúc " + TS_FMT.format(sign.signedAt()));
                case "NEEDS_RESIGN" -> "Cần ký lại sau điều chỉnh điểm (Phiên bản " + sign.revision() + ")";
                default -> "Chưa ký duyệt (Phiên bản " + sign.revision() + ")";
            };

            sb.append("""
                    <div class="sign-box">
                      <div class="sign-col">
                        <div class="bold">GIÁO VIÊN CHỦ NHIỆM</div>
                        <div style="margin-top:42px;font-style:italic">(Ký và ghi rõ họ tên)</div>
                      </div>
                      <div class="sign-col">
                        <div class="bold">HIỆU TRƯỞNG PHÊ DUYỆT</div>
                        <div style="margin-top:8px">{{SIGN_LABEL}}</div>
                      </div>
                    </div>
                    <div class="note">Ghi chú: Ngưỡng xếp loại lấy từ cấu hình hệ thống theo Thông tư 22/2021/TT-BGDĐT (cần thầy cô đối chiếu nghiệp vụ khi nghiệm thu).</div>
                    """.replace("{{SIGN_LABEL}}", signLabel));
            sb.append("</div>");
        }
        sb.append("</body></html>");
        return sb.toString();
    }

    private static void appendTermColumns(StringBuilder sb, String mode, SubjectTermEntryDto term) {
        if ("COMMENT".equals(mode)) {
            sb.append("<td class=\"num\">—</td><td class=\"num\">—</td><td class=\"num\">—</td>")
                    .append("<td class=\"num\"><strong>")
                    .append(formatSubjectCell(mode, null, term == null ? null : term.commentValue()))
                    .append("</strong></td>");
            return;
        }
        String txText = "—";
        if (term != null && term.txScores() != null && !term.txScores().isEmpty()) {
            txText = term.txScores().stream()
                    .map(v -> v == null ? "—" : v.toPlainString())
                    .collect(java.util.stream.Collectors.joining("; "));
        }
        sb.append("<td class=\"num\">").append(esc(txText)).append("</td>")
                .append("<td class=\"num\">").append(term == null || term.gkScore() == null ? "—" : term.gkScore().toPlainString()).append("</td>")
                .append("<td class=\"num\">").append(term == null || term.ckScore() == null ? "—" : term.ckScore().toPlainString()).append("</td>")
                .append("<td class=\"num\"><strong>").append(formatSubjectCell(mode, term == null ? null : term.average(), null)).append("</strong></td>");
    }

    private static String formatSubjectCell(String mode, BigDecimal avg, String comment) {
        if ("COMMENT".equals(mode)) {
            if (comment == null) return "—";
            return "DAT".equals(comment) ? "Đạt" : "Chưa đạt";
        }
        return avg == null ? "—" : avg.toPlainString();
    }

    private static String labelLevel(String level) {
        if (level == null) return "—";
        return switch (level) {
            case "TOT" -> "Tốt";
            case "KHA" -> "Khá";
            case "DAT" -> "Đạt";
            case "CHUA_DAT" -> "Chưa đạt";
            default -> esc(level);
        };
    }

    private static String labelAward(String award) {
        if (award == null) return "—";
        return switch (award) {
            case "HS_XUAT_SAC" -> "Học sinh Xuất sắc";
            case "HS_GIOI" -> "Học sinh Giỏi";
            default -> esc(award);
        };
    }

    private static String labelPromotion(String promo) {
        if (promo == null) return "—";
        return switch (promo) {
            case "LEN_LOP" -> "Được lên lớp";
            case "REN_LUYEN_HE" -> "Rèn luyện trong hè";
            case "KIEM_TRA_LAI" -> "Kiểm tra, đánh giá lại";
            case "REN_LUYEN_HE_VA_KIEM_TRA_LAI" -> "Rèn luyện trong hè và kiểm tra, đánh giá lại";
            case "O_LAI" -> "Không được lên lớp";
            default -> esc(promo);
        };
    }

    private static String formatAbsences(Integer excused, Integer unexcused) {
        if (excused == null && unexcused == null) return "—";
        return (excused == null ? 0 : excused) + " / " + (unexcused == null ? 0 : unexcused);
    }

    private static String esc(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }
}
