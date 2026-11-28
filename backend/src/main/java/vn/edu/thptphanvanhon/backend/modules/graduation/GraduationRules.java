package vn.edu.thptphanvanhon.backend.modules.graduation;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static vn.edu.thptphanvanhon.backend.modules.graduation.GraduationDtos.*;

final class GraduationRules {
    private GraduationRules() {}

    static final List<String> REQUIRED = List.of("TOAN","VAN");
    static final Map<String,String> OPTIONS = Map.ofEntries(
            Map.entry("LY","Vật lí"),Map.entry("HOA","Hóa học"),Map.entry("SINH","Sinh học"),
            Map.entry("SU","Lịch sử"),Map.entry("DIA","Địa lí"),Map.entry("GDCD","Giáo dục kinh tế và pháp luật"),
            Map.entry("TIN_HOC","Tin học"),Map.entry("CONG_NGHE_CN","Công nghệ Công nghiệp"),
            Map.entry("CONG_NGHE_NN","Công nghệ Nông nghiệp"),Map.entry("ANH","Tiếng Anh"),
            Map.entry("NGA","Tiếng Nga"),Map.entry("PHAP","Tiếng Pháp"),Map.entry("TRUNG","Tiếng Trung Quốc"),
            Map.entry("DUC","Tiếng Đức"),Map.entry("NHAT","Tiếng Nhật"),Map.entry("HAN","Tiếng Hàn"));
    static final List<String> FOREIGN = List.of("ANH","NGA","PHAP","TRUNG","DUC","NHAT","HAN");

    static List<ExamSubject> electives(Set<String> taught,String technologyTrack) {
        var offered = new ArrayList<ExamSubject>();
        for (String subject : List.of("LY","HOA","SINH","SU","DIA","GDCD","TIN_HOC")) {
            if (taught.contains(subject)) offered.add(new ExamSubject(subject,OPTIONS.get(subject)));
        }
        if (technologyTrack!=null && taught.contains("CONG_NGHE")) {
            offered.add(new ExamSubject(technologyTrack,OPTIONS.get(technologyTrack)));
        }
        for (String language : FOREIGN) offered.add(new ExamSubject(language,OPTIONS.get(language)));
        return List.copyOf(offered);
    }

    static boolean validElectives(List<String> selected,List<ExamSubject> offered) {
        if (selected==null || selected.size()!=2 || selected.getFirst()==null
                || selected.getLast()==null || selected.getFirst().equals(selected.getLast())) return false;
        if (selected.stream().filter(FOREIGN::contains).count()>1) return false;
        var allowed = offered.stream().map(ExamSubject::code).toList();
        return allowed.containsAll(selected);
    }

    static boolean priority(BigDecimal points) { return allowed(points,"0","0.25","0.50"); }
    static boolean incentive(BigDecimal points) { return allowed(points,"0","1","1.5","2"); }

    private static boolean allowed(BigDecimal points,String... choices) {
        return points!=null && java.util.Arrays.stream(choices).map(BigDecimal::new)
                .anyMatch(x -> x.compareTo(points)==0);
    }

    record Calculation(BigDecimal examAverage,BigDecimal schoolAverage,BigDecimal graduationScore,boolean pass) {}

    static Calculation calculate(List<Score> scores,List<YearAverage> years,BigDecimal priority,BigDecimal incentive) {
        BigDecimal total = scores.stream().map(Score::score).reduce(BigDecimal.ZERO,BigDecimal::add);
        BigDecimal weighted = years.stream().map(y -> y.average().multiply(BigDecimal.valueOf(y.gradeLevel()-9)))
                .reduce(BigDecimal.ZERO,BigDecimal::add);
        BigDecimal school = weighted.divide(BigDecimal.valueOf(6),2,RoundingMode.HALF_UP);
        BigDecimal exam = total.divide(BigDecimal.valueOf(4),2,RoundingMode.HALF_UP);
        BigDecimal result = total.add(incentive).divide(BigDecimal.valueOf(4)).add(school)
                .divide(BigDecimal.valueOf(2)).add(priority).setScale(2,RoundingMode.HALF_UP);
        return new Calculation(exam,school,result,result.compareTo(BigDecimal.valueOf(5))>=0
                && scores.stream().allMatch(s -> s.score().compareTo(BigDecimal.ONE)>0));
    }

    static String label(String code) {
        return switch (code) {
            case "NOT_REGISTERED" -> "Chưa đăng ký";
            case "REGISTERED" -> "Đã đăng ký";
            case "VERIFIED" -> "Đã xác nhận hồ sơ";
            case "RESULT_RECORDED" -> "Đã nhập điểm thi";
            case "DECIDED" -> "Đã có quyết định";
            case "PENDING" -> "Chưa mở đăng ký";
            case "REGISTRATION" -> "Đang đăng ký";
            case "READY" -> "Chờ kỳ thi";
            case "RESULTS" -> "Nhập điểm và xét tốt nghiệp";
            case "FINALIZED" -> "Đã hoàn tất";
            default -> code;
        };
    }
}
