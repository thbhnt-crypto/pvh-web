package vn.edu.thptphanvanhon.backend.modules.staffeval;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

final class StaffEvaluationRules {
    enum Level {
        CHUA_DAT("Chưa đạt"), DAT("Đạt"), KHA("Khá"), TOT("Tốt");
        final String label;
        Level(String label) { this.label = label; }
    }

    record Criterion(String code,String label,String group,String groupLabel) {}

    private static final List<Criterion> HISTORICAL = List.of(
            criterion(1,1,"Đạo đức nhà giáo","Phẩm chất nhà giáo"),
            criterion(2,1,"Phong cách nhà giáo","Phẩm chất nhà giáo"),
            criterion(3,2,"Phát triển chuyên môn bản thân","Phát triển chuyên môn, nghiệp vụ"),
            criterion(4,2,"Xây dựng kế hoạch dạy học và giáo dục","Phát triển chuyên môn, nghiệp vụ"),
            criterion(5,2,"Sử dụng phương pháp dạy học và giáo dục","Phát triển chuyên môn, nghiệp vụ"),
            criterion(6,2,"Kiểm tra, đánh giá học sinh","Phát triển chuyên môn, nghiệp vụ"),
            criterion(7,2,"Tư vấn và hỗ trợ học sinh","Phát triển chuyên môn, nghiệp vụ"),
            criterion(8,3,"Xây dựng văn hóa nhà trường","Xây dựng môi trường giáo dục"),
            criterion(9,3,"Thực hiện quyền dân chủ trong nhà trường","Xây dựng môi trường giáo dục"),
            criterion(10,3,"Trường học an toàn, phòng chống bạo lực","Xây dựng môi trường giáo dục"),
            criterion(11,4,"Tạo dựng quan hệ với cha mẹ học sinh","Quan hệ nhà trường, gia đình và xã hội"),
            criterion(12,4,"Phối hợp thực hiện hoạt động dạy học","Quan hệ nhà trường, gia đình và xã hội"),
            criterion(13,4,"Phối hợp giáo dục đạo đức và lối sống","Quan hệ nhà trường, gia đình và xã hội"),
            criterion(14,5,"Sử dụng ngoại ngữ hoặc tiếng dân tộc","Ngoại ngữ, công nghệ và thiết bị"),
            criterion(15,5,"Ứng dụng công nghệ và khai thác thiết bị","Ngoại ngữ, công nghệ và thiết bị"));

    private static final List<Criterion> MODERN = List.of(
            new Criterion("ETHICS","Đạo đức và quy tắc ứng xử của nhà giáo","ETHICS","Đạo đức nghề nghiệp"),
            new Criterion("TRAINING","Trình độ đào tạo và bồi dưỡng theo hạng","TRAINING","Đào tạo, bồi dưỡng"),
            new Criterion("DUTIES","Nhiệm vụ giảng dạy và giáo dục theo hạng","DUTIES","Nhiệm vụ"),
            new Criterion("PLANNING","Xây dựng và thực hiện kế hoạch giáo dục","PRACTICE","Chuyên môn, nghiệp vụ"),
            new Criterion("METHODS","Phương pháp dạy học, giáo dục và đánh giá","PRACTICE","Chuyên môn, nghiệp vụ"),
            new Criterion("GUIDANCE","Tư vấn, hỗ trợ học sinh; phối hợp với gia đình","PRACTICE","Chuyên môn, nghiệp vụ"),
            new Criterion("DIGITAL","Ứng dụng công nghệ, học liệu số và ngoại ngữ theo nhiệm vụ","PRACTICE","Chuyên môn, nghiệp vụ"));

    private StaffEvaluationRules() {}

    static List<Criterion> criteria(String framework,String rank) {
        if ("TT20_2018".equals(framework)) return HISTORICAL;
        var list = new ArrayList<>(MODERN);
        if ("HANG_II".equals(rank) || "HANG_I".equals(rank)) {
            list.add(new Criterion("MENTORING","Hỗ trợ đồng nghiệp và sinh hoạt chuyên môn","PRACTICE","Chuyên môn, nghiệp vụ"));
        }
        if ("HANG_I".equals(rank)) {
            list.add(new Criterion("LEADERSHIP","Dẫn dắt chuyên môn và đổi mới giáo dục","PRACTICE","Chuyên môn, nghiệp vụ"));
        }
        return List.copyOf(list);
    }

    static Level overall(String framework,List<Criterion> criteria,Map<String,Level> ratings) {
        if (ratings.containsValue(Level.CHUA_DAT)) return Level.CHUA_DAT;
        if ("TT30_2026".equals(framework)) {
            return ratings.values().stream().min(Level::compareTo).orElseThrow();
        }
        var key = criteria.stream().filter(c -> "G2".equals(c.group())).map(Criterion::code).toList();
        long good = ratings.values().stream().filter(v -> v == Level.TOT).count();
        long fairlyGood = ratings.values().stream().filter(v -> v.ordinal()>=Level.KHA.ordinal()).count();
        int minimum = Math.ceilDiv(criteria.size()*2,3);
        if (fairlyGood == criteria.size() && good >= minimum && key.stream().allMatch(k -> ratings.get(k)==Level.TOT)) {
            return Level.TOT;
        }
        if (fairlyGood >= minimum && key.stream().allMatch(k -> ratings.get(k).ordinal()>=Level.KHA.ordinal())) {
            return Level.KHA;
        }
        return Level.DAT;
    }

    private static Criterion criterion(int index,int group,String label,String groupLabel) {
        return new Criterion("TC%02d".formatted(index),label,"G"+group,groupLabel);
    }
}
