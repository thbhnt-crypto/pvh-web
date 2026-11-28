package vn.edu.thptphanvanhon.backend.modules.ai;

import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.text.Normalizer;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

public final class AiTextUtils {
    public static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final String DISCLAIMER = "Trợ lý chỉ dùng dữ liệu bạn được phép xem";

    private AiTextUtils() {}

    public record RoleProfile(String roleGroup, String roleLabel, List<String> suggestions) {}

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
        // Mở rộng các từ viết tắt phổ biến trong trường học
        String padded = " " + ascii + " ";
        padded = padded
                .replace(" tkb ", " thoi khoa bieu ")
                .replace(" dtb ", " diem trung binh ")
                .replace(" dtbmhk ", " diem trung binh mon hoc ky ")
                .replace(" dtbmcn ", " diem trung binh mon ca nam ")
                .replace(" gvcn ", " giao vien chu nhiem ")
                .replace(" bgh ", " ban giam hieu ")
                .replace(" tt22 ", " thong tu 22 ")
                .replace(" sgk ", " sach giao khoa ")
                .replace(" hsxs ", " hoc sinh xuat sac ")
                .replace(" hsg ", " hoc sinh gioi ")
                .replace(" ktpl ", " giao duc kinh te phap luat ")
                .replace(" gdtc ", " the duc ")
                .replace(" gddp ", " giao duc dia phuong ")
                .replace(" hdtn ", " hoat dong trai nghiem ");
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
     */
    public static Integer resolveTargetDayOfWeek(String normText, LocalDate todayVn) {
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
                    "Có bao nhiêu sổ điểm đã khóa và chưa khóa?"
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
                    "Quy định nhập điểm thi bù lần 2 theo Thông tư 22?"
            ));
        }
        if (roles.contains("guardian")) {
            return new RoleProfile("GUARDIAN", "Phụ huynh", List.of(
                    "Hôm nay con tôi học những môn gì?",
                    "Điểm các môn đã công bố của con tôi trong học kỳ này?",
                    "Kết quả học bạ năm học trước của con tôi?",
                    "Con tôi vắng bao nhiêu buổi từ đầu năm học?",
                    "Con tôi đang mượn sách thư viện nào, khi nào hết hạn?"
            ));
        }
        if (roles.contains("student")) {
            return new RoleProfile("STUDENT", "Học sinh", List.of(
                    "Hôm nay em học gì?",
                    "Điểm Toán và điểm trung bình các môn của em?",
                    "Sách em mượn khi nào hết hạn?",
                    "Em nghỉ bao nhiêu buổi trong năm học này?",
                    "Lớp em đang có đề ôn tập trực tuyến nào được giao?",
                    "Kết quả học bạ năm trước của em thế nào?"
            ));
        }
        return new RoleProfile("STAFF", "Cán bộ nhân viên", List.of(
                "Nội quy giờ giấc học tập của trường thế nào?",
                "Quy định đánh giá xếp loại học sinh theo Thông tư 22?",
                "Hướng dẫn sử dụng cổng thông tin nhà trường?"
        ));
    }
}
