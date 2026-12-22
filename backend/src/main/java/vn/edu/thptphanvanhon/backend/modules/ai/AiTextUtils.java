package vn.edu.thptphanvanhon.backend.modules.ai;

import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class AiTextUtils {
    public static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final DateTimeFormatter VN_DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    public static final DateTimeFormatter VN_SHORT_DATE_FMT = DateTimeFormatter.ofPattern("dd/MM");
    public static final String DISCLAIMER = "Trợ lý chỉ dùng dữ liệu bạn được phép xem";

    public static final Pattern STUDENT_CODE_PATTERN = Pattern.compile(
            "\\b(DS-HS-\\d{2,8}|DEMO-HS-(?:\\d{2,6}|OTHER)|HS-?\\d{3,10})\\b",
            Pattern.CASE_INSENSITIVE);
    public static final Pattern STAFF_CODE_PATTERN = Pattern.compile(
            "\\b(DS-CB-\\d{2,8}|DEMO-CB-\\d{2,8}|CB-?\\d{3,10}|GV-?\\d{3,10})\\b",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern EXPLICIT_MA_HS_PATTERN = Pattern.compile(
            "\\bma\\s+(?:hoc\\s+sinh|hs)\\s*:?\\s*([a-z0-9\\-]{3,20})\\b",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern PHONE_PATTERN = Pattern.compile("(?<!\\d)(?:\\+?84|0)\\d{8,10}(?!\\d)");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}");
    private static final Pattern CCCD_PATTERN = Pattern.compile("(?<!\\d)\\d{12}(?!\\d)");
    private static final Pattern BOLD_LABELED_STUDENT_PATTERN = Pattern.compile(
            "\\*\\*[^\\n*()]{2,60}\\s*\\((?:DS-HS-\\d{2,8}|DEMO-HS-(?:\\d{2,6}|OTHER)|HS-?\\d{3,10})\\)\\*\\*",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern PLAIN_LABELED_STUDENT_PATTERN = Pattern.compile(
            "(?<=của\\s|cho\\s|—\\s|–\\s|:\\s)[^\\n*()—–:,]{2,50}\\s*\\((?:DS-HS-\\d{2,8}|DEMO-HS-(?:\\d{2,6}|OTHER)|HS-?\\d{3,10})\\)",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private AiTextUtils() {}

    public record RoleProfile(String roleGroup, String roleLabel, List<String> suggestions) {}

    public record MaskedContacts(String maskedText, Map<String, String> placeholders) {}

    /**
     * Kiểm tra các định danh cá nhân TUYỆT ĐỐI KHÔNG gửi ra LLM ngoài (mã HS, mã CB, CCCD 12 số).
     */
    public static boolean containsStrictPersonalIdentifier(String raw) {
        if (raw == null || raw.isBlank()) {
            return false;
        }
        if (STUDENT_CODE_PATTERN.matcher(raw).find()
                || STAFF_CODE_PATTERN.matcher(raw).find()
                || CCCD_PATTERN.matcher(raw).find()) {
            return true;
        }
        String norm = normalizeAscii(raw);
        return EXPLICIT_MA_HS_PATTERN.matcher(norm).find()
                || containsAny(norm, "ma can bo", "ma giao vien", "so cccd", "can cuoc cong dan");
    }

    /**
     * Thay thế số điện thoại liên hệ và email công vụ bằng placeholder [SDT_i], [EMAIL_i] trước khi gửi sang LLM
     * để khôi phục nguyên vẹn sau khi LLM sinh/chỉnh sửa bài viết.
     */
    public static MaskedContacts maskContactsForLlm(String raw) {
        if (raw == null || raw.isBlank()) {
            return new MaskedContacts(raw == null ? "" : raw, Map.of());
        }
        Map<String, String> placeholders = new LinkedHashMap<>();
        Map<String, String> reverse = new LinkedHashMap<>();

        StringBuilder emailOut = new StringBuilder();
        Matcher em = EMAIL_PATTERN.matcher(raw);
        int emailIdx = 1;
        while (em.find()) {
            String value = em.group();
            String token = reverse.get(value);
            if (token == null) {
                token = "[EMAIL_" + (emailIdx++) + "]";
                reverse.put(value, token);
                placeholders.put(token, value);
            }
            em.appendReplacement(emailOut, Matcher.quoteReplacement(token));
        }
        em.appendTail(emailOut);

        StringBuilder phoneOut = new StringBuilder();
        Matcher pm = PHONE_PATTERN.matcher(emailOut.toString());
        int phoneIdx = 1;
        while (pm.find()) {
            String value = pm.group();
            String token = reverse.get(value);
            if (token == null) {
                token = "[SDT_" + (phoneIdx++) + "]";
                reverse.put(value, token);
                placeholders.put(token, value);
            }
            pm.appendReplacement(phoneOut, Matcher.quoteReplacement(token));
        }
        pm.appendTail(phoneOut);

        return new MaskedContacts(phoneOut.toString(), Collections.unmodifiableMap(placeholders));
    }

    public static String restoreMaskedContacts(String raw, Map<String, String> placeholders) {
        if (raw == null || raw.isEmpty() || placeholders == null || placeholders.isEmpty()) {
            return raw;
        }
        String out = raw;
        for (Map.Entry<String, String> entry : placeholders.entrySet()) {
            out = out.replace(entry.getKey(), entry.getValue());
        }
        return out;
    }

    /**
     * Ẩn danh toàn bộ thông tin định danh cá nhân (họ tên người dùng, nhãn "Họ tên (Mã HS)",
     * mã HS/CB, SĐT, email, CCCD) trước khi gửi ngữ cảnh số liệu học tập sang mô hình ngôn ngữ ngoài.
     */
    public static String anonymizeForLlm(String raw, String viewerFullName) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String s = BOLD_LABELED_STUDENT_PATTERN.matcher(raw).replaceAll("[Học sinh]");
        s = PLAIN_LABELED_STUDENT_PATTERN.matcher(s).replaceAll("[Học sinh]");
        if (viewerFullName != null && viewerFullName.trim().length() >= 3) {
            s = Pattern.compile(Pattern.quote(viewerFullName.trim()), Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE)
                    .matcher(s)
                    .replaceAll("[Người dùng]");
        }
        s = STUDENT_CODE_PATTERN.matcher(s).replaceAll("[Mã HS]");
        s = STAFF_CODE_PATTERN.matcher(s).replaceAll("[Mã CB]");
        s = EMAIL_PATTERN.matcher(s).replaceAll("[Email]");
        s = CCCD_PATTERN.matcher(s).replaceAll("[CCCD]");
        s = PHONE_PATTERN.matcher(s).replaceAll("[SĐT]");
        return s.trim();
    }

    public static String formatStructuredDataForLlm(AiService.StructuredData data, String viewerFullName) {
        if (data == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        if (data.title() != null && !data.title().isBlank()) {
            sb.append("Tiêu đề bảng: ").append(anonymizeForLlm(data.title(), viewerFullName)).append("\n");
        }
        if ("TABLE".equalsIgnoreCase(data.kind()) && data.columns() != null && !data.columns().isEmpty()
                && data.rows() != null && !data.rows().isEmpty()) {
            sb.append(String.join(" | ", data.columns())).append("\n");
            int limit = Math.min(data.rows().size(), 25);
            for (int i = 0; i < limit; i++) {
                List<String> row = data.rows().get(i);
                List<String> cleaned = row.stream()
                        .map(cell -> anonymizeForLlm(cell, viewerFullName))
                        .toList();
                sb.append(String.join(" | ", cleaned)).append("\n");
            }
        } else if (data.items() != null && !data.items().isEmpty()) {
            for (AiService.MetricItem item : data.items()) {
                sb.append("- ").append(anonymizeForLlm(item.label(), viewerFullName))
                        .append(": ").append(anonymizeForLlm(item.value(), viewerFullName));
                if (item.badge() != null && !item.badge().isBlank()) {
                    sb.append(" (").append(anonymizeForLlm(item.badge(), viewerFullName)).append(")");
                }
                sb.append("\n");
            }
        }
        return sb.toString().trim();
    }

    public static String formatVnDate(LocalDate d) {
        return d == null ? "—" : d.format(VN_DATE_FMT);
    }

    public static String formatVnDateObj(Object raw) {
        if (raw == null) {
            return "—";
        }
        if (raw instanceof LocalDate ld) {
            return ld.format(VN_DATE_FMT);
        }
        if (raw instanceof java.sql.Date sd) {
            return sd.toLocalDate().format(VN_DATE_FMT);
        }
        String s = String.valueOf(raw).trim();
        if (s.isEmpty() || "null".equalsIgnoreCase(s)) {
            return "—";
        }
        if (s.length() >= 10 && s.charAt(4) == '-' && s.charAt(7) == '-') {
            try {
                return LocalDate.parse(s.substring(0, 10)).format(VN_DATE_FMT);
            } catch (Exception ignored) {
                // fall through
            }
        }
        return s;
    }

    public static String cleanAcademicDisplayName(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String cleaned = raw.trim()
                .replaceFirst("(?i)^DEMO-SCHOOL\\s+", "")
                .replaceFirst("(?i)^DEMO\\s+", "")
                .trim();
        return cleaned.isEmpty() ? raw.trim() : cleaned;
    }

    public static String extractStudentCode(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        Matcher m = STUDENT_CODE_PATTERN.matcher(raw);
        if (m.find()) {
            return m.group(1).toUpperCase(Locale.ROOT);
        }
        String norm = normalizeAscii(raw);
        Matcher m2 = EXPLICIT_MA_HS_PATTERN.matcher(norm);
        if (m2.find()) {
            return m2.group(1).toUpperCase(Locale.ROOT);
        }
        return null;
    }

    /**
     * Bộ lọc bảo mật chung trước khi gọi mô hình ngôn ngữ bên ngoài (Gemini/Claude/OpenAI):
     * chặn tuyệt đối nếu văn bản chứa mã học sinh, mã cán bộ, số điện thoại, CCCD 12 số hoặc địa chỉ email.
     */
    public static boolean containsSensitiveIdentifier(String raw) {
        if (raw == null || raw.isBlank()) {
            return false;
        }
        if (STUDENT_CODE_PATTERN.matcher(raw).find()
                || STAFF_CODE_PATTERN.matcher(raw).find()
                || PHONE_PATTERN.matcher(raw).find()
                || EMAIL_PATTERN.matcher(raw).find()
                || CCCD_PATTERN.matcher(raw).find()) {
            return true;
        }
        String norm = normalizeAscii(raw);
        return EXPLICIT_MA_HS_PATTERN.matcher(norm).find()
                || containsAny(norm, "ma can bo", "ma giao vien", "so cccd", "can cuoc cong dan");
    }

    public static String normalizeAscii(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String replaced = raw.replace('đ', 'd').replace('Đ', 'D');
        String ascii = Normalizer.normalize(replaced, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9\\-]+", " ")
                .trim()
                .replaceAll("\\s+", " ");
        String padded = " " + ascii + " ";
        padded = padded
                .replace(" tkb ", " thoi khoa bieu ")
                .replace(" dtb ", " diem trung binh ")
                .replace(" dtbmhk ", " diem trung binh mon hoc ky ")
                .replace(" dtbmcn ", " diem trung binh mon ca nam ")
                .replace(" gvcn ", " giao vien chu nhiem ")
                .replace(" bgh ", " ban giam hieu ")
                .replace(" tt22 ", " thong tu 22 ")
                .replace(" tt15 ", " thong tu 15 ")
                .replace(" tt89 ", " thong tu 89 ")
                .replace(" tt32 ", " thong tu 32 ")
                .replace(" sgk ", " sach giao khoa ")
                .replace(" hsxs ", " hoc sinh xuat sac ")
                .replace(" hsg ", " hoc sinh gioi ")
                .replace(" ktpl ", " giao duc kinh te phap luat ")
                .replace(" gdtc ", " the duc ")
                .replace(" gddp ", " giao duc dia phuong ")
                .replace(" hdtn ", " hoat dong trai nghiem ")
                .replace(" clb ", " cau lac bo ");
        return padded.trim().replaceAll("\\s+", " ");
    }

    public static boolean containsAny(String normText, String... phrases) {
        String padded = " " + normText + " ";
        for (String ph : phrases) {
            if (padded.contains(" " + ph + " ")) {
                return true;
            }
        }
        return false;
    }

    public static String resolveSubjectId(String normText) {
        String p = " " + normText + " ";
        if (p.contains(" tin hoc ") || p.contains(" mon tin ")) return "TIN_HOC";
        if (p.contains(" ngu van ") || p.contains(" mon van ") || p.contains(" diem van ")) return "VAN";
        if (p.contains(" tieng anh ") || p.contains(" ngoai ngu ") || p.contains(" mon anh ") || p.contains(" diem anh ")) return "ANH";
        if (p.contains(" vat li ") || p.contains(" vat ly ") || p.contains(" mon ly ") || p.contains(" diem ly ")) return "LY";
        if (p.contains(" hoa hoc ") || p.contains(" mon hoa ") || p.contains(" diem hoa ")) return "HOA";
        if (p.contains(" sinh hoc ") || p.contains(" mon sinh ") || p.contains(" diem sinh ")) return "SINH";
        if (p.contains(" lich su ") || p.contains(" mon su ") || p.contains(" diem su ")) return "SU";
        if (p.contains(" dia li ") || p.contains(" dia ly ") || p.contains(" mon dia ") || p.contains(" diem dia ")) return "DIA";
        if (p.contains(" kinh te phap luat ") || p.contains(" gdcd ") || p.contains(" giao duc cong dan ")) return "GDCD";
        if (p.contains(" cong nghe ")) return "CONG_NGHE";
        if (p.contains(" quoc phong ") || p.contains(" qpan ") || p.contains(" gdqp ")) return "QPAN";
        if (p.contains(" the duc ") || p.contains(" gdtc ")) return "THE_DUC";
        if (p.contains(" dia phuong ") || p.contains(" gddp ")) return "GD_DIA_PHUONG";
        if (p.contains(" trai nghiem ") || p.contains(" huong nghiep ") || p.contains(" hdtn ")) return "HDTN_HN";
        if (p.contains(" toan ")) return "TOAN";
        return null;
    }

    /**
     * Trả về 1..6 (Thứ 2..Thứ 7), 7 (Chủ nhật), hoặc null nếu hỏi cả tuần.
     * Nếu câu hỏi vừa nêu "hôm nay" vừa nêu "cả tuần" (ví dụ "Lịch dạy hôm nay và cả tuần của tôi thế nào?"),
     * trả về null để hiển thị đầy đủ cả tuần (hàm gọi sẽ nêu thêm dòng tổng hợp hôm nay).
     */
    public static Integer resolveTargetDayOfWeek(String normText, LocalDate todayVn) {
        if (containsAny(normText, "ca tuan", "trong tuan", "nguyen tuan")) {
            return null;
        }
        if (containsAny(normText, "hom nay", "chieu nay", "sang nay")) {
            return todayVn.getDayOfWeek().getValue();
        }
        if (containsAny(normText, "ngay mai", "sang mai", "chieu mai")) {
            return todayVn.plusDays(1).getDayOfWeek().getValue();
        }
        if (containsAny(normText, "thu hai", "thu 2")) return 1;
        if (containsAny(normText, "thu ba", "thu 3")) return 2;
        if (containsAny(normText, "thu tu", "thu 4")) return 3;
        if (containsAny(normText, "thu nam", "thu 5")) return 4;
        if (containsAny(normText, "thu sau", "thu 6")) return 5;
        if (containsAny(normText, "thu bay", "thu 7")) return 6;
        if (containsAny(normText, "chu nhat")) return 7;
        return null;
    }

    public static String vietnameseDayLabel(int isoDay) {
        return switch (isoDay) {
            case 1 -> "Thứ Hai";
            case 2 -> "Thứ Ba";
            case 3 -> "Thứ Tư";
            case 4 -> "Thứ Năm";
            case 5 -> "Thứ Sáu";
            case 6 -> "Thứ Bảy";
            case 7 -> "Chủ Nhật";
            default -> "Thứ " + (isoDay + 1);
        };
    }

    public static RoleProfile profileFor(UserPrincipal p) {
        if (p == null || p.getGrants() == null || p.getGrants().isEmpty()) {
            return new RoleProfile("GUEST", "Khách tham quan", List.of(
                    "Thông tin tuyển sinh lớp 10 và các tổ hợp môn tự chọn?",
                    "Địa chỉ và thông tin liên hệ của Trường THPT Phan Văn Hớn?",
                    "Quy định mượn sách tại Thư viện nhà trường thế nào?",
                    "Điều kiện xét danh hiệu Học sinh Xuất sắc theo Thông tư 22?"
            ));
        }
        Set<String> roles = new HashSet<>();
        for (GrantDto g : p.getGrants()) {
            roles.add(g.getRoleId());
        }
        if (roles.contains("principal") || roles.contains("hieu_truong")
                || roles.contains("pho_hieu_truong") || roles.contains("giao_vu")) {
            return new RoleProfile("REGISTRAR_BGH", "Ban Giám hiệu / Giáo vụ", List.of(
                    "Tỉ lệ chuyên cần toàn trường tuần này là bao nhiêu?",
                    "Tổng sĩ số học sinh đang học theo từng khối?",
                    "Phổ kết quả học tập và danh hiệu năm học trước?",
                    "Thời khóa biểu học kỳ hiện tại đã công bố chưa?",
                    "Có bao nhiêu sổ điểm đã khóa và chưa khóa?",
                    "Hiện có bao nhiêu đơn nghỉ phép chờ duyệt?",
                    "Hiện có bao nhiêu công văn quá hạn chưa hoàn thành?"
            ));
        }
        if (roles.contains("thu_thu")) {
            return new RoleProfile("LIBRARIAN", "Thủ thư", List.of(
                    "Hiện có bao nhiêu sách mượn quá hạn và yêu cầu chờ duyệt?",
                    "Thống kê tổng quan kho sách giấy và thẻ thư viện?",
                    "Quy định thời hạn mượn và gia hạn sách giáo khoa?"
            ));
        }
        if (roles.contains("to_truong") || roles.contains("to_pho")
                || roles.contains("gv_chunhiem") || roles.contains("gv_bomon") || roles.contains("teacher")) {
            return new RoleProfile("TEACHER", "Giáo viên", List.of(
                    "Lịch dạy hôm nay và cả tuần của tôi thế nào?",
                    "Lớp chủ nhiệm hôm nay có ai vắng và học sinh nào cần lưu ý?",
                    "Các sổ điểm bộ môn của tôi đã nhập và công bố chưa?",
                    "Tổ chuyên môn của tôi có kế hoạch nào đang chờ duyệt?",
                    "Lịch coi thi tập trung của tôi trong học kỳ này?",
                    "Các tiết dạy thay tôi được phân công?",
                    "Cảnh báo y tế (dị ứng, lưu ý chăm sóc) của lớp chủ nhiệm?",
                    "Quy định nhập điểm thi bù lần 2 theo Thông tư 22?"
            ));
        }
        if (roles.contains("guardian")) {
            return new RoleProfile("GUARDIAN", "Phụ huynh", List.of(
                    "Hôm nay con tôi học những môn gì?",
                    "Điểm các môn đã công bố của con tôi trong học kỳ này?",
                    "Kết quả học bạ năm học trước của con tôi?",
                    "Con tôi vắng bao nhiêu buổi từ đầu năm học?",
                    "Con tôi đang mượn sách thư viện nào, khi nào hết hạn?",
                    "Lịch thi tập trung, phòng thi và số báo danh của con tôi?",
                    "Khoản phải nộp và đã nộp năm học này của con tôi?",
                    "Lịch họp phụ huynh lớp của con tôi khi nào?",
                    "Con tôi đang tham gia câu lạc bộ nào?",
                    "Tình hình đăng ký thi tốt nghiệp THPT của con tôi?"
            ));
        }
        if (roles.contains("student")) {
            return new RoleProfile("STUDENT", "Học sinh", List.of(
                    "Hôm nay em học gì?",
                    "Điểm Toán và điểm trung bình các môn của em?",
                    "Sách em mượn khi nào hết hạn?",
                    "Em nghỉ bao nhiêu buổi trong năm học này?",
                    "Lớp em đang có đề ôn tập trực tuyến nào được giao?",
                    "Kết quả học bạ năm trước của em thế nào?",
                    "Lịch thi tập trung, phòng thi và số báo danh của em?",
                    "Khoản phải nộp và đã nộp năm học này của em?",
                    "Lịch họp phụ huynh lớp em khi nào?",
                    "Em đang tham gia câu lạc bộ nào?",
                    "Tình hình đăng ký thi tốt nghiệp THPT của em?"
            ));
        }
        return new RoleProfile("STAFF", "Cán bộ nhân viên", List.of(
                "Nội quy giờ giấc học tập của trường thế nào?",
                "Quy định đánh giá xếp loại học sinh theo Thông tư 22?",
                "Hướng dẫn sử dụng cổng thông tin nhà trường?"
        ));
    }
}
