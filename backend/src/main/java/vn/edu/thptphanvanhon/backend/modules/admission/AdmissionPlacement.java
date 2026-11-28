package vn.edu.thptphanvanhon.backend.modules.admission;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;

import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionDtos.*;
import static vn.edu.thptphanvanhon.backend.modules.admission.AdmissionStore.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
class AdmissionPlacement {
    static final int CLASS_CAP = 45;
    private static final Comparator<Application> PRIORITY = Comparator.comparing(Application::totalScore).reversed()
            .thenComparing(Application::applicationCode);

    private final AdmissionStore store;
    private final AdmissionService admission;

    Placement get(long id) { return view(store.campaign(id, false)); }

    @Transactional
    Placement preview(long id) {
        var c = store.campaign(id, true);
        AdmissionService.editable(c);
        var former = new HashMap<String, ClassRow>();
        for (var cls : store.classes(id)) former.put(cls.name(), cls);
        admission.clearPlacement(id);

        Comparator<Application> priority = "SCORE_EXAM_NUMBER".equals(c.choicePriority())
                ? Comparator.comparing(Application::totalScore).reversed().thenComparing(Application::examNumber)
                : PRIORITY;
        var eligible = store.applications(id).stream().map(ApplicationRow::application)
                .filter(a -> "DA_NHAP_HOC".equals(a.status())).sorted(priority).toList();
        var quotas = new HashMap<String, Integer>();
        for (var offer : store.offers(id)) quotas.put(offer.combinationCode(), offer.quota());

        Map<String, List<Application>> combinations = new TreeMap<>();
        for (var a : eligible) {
            String code = available(quotas, a.firstChoice()) ? a.firstChoice()
                    : available(quotas, a.secondChoice()) ? a.secondChoice() : null;
            if (code == null) {
                issue(a.id(), a.firstChoice() == null ? "Chưa chọn tổ hợp." : "Hai nguyện vọng đã hết chỉ tiêu.");
                continue;
            }
            quotas.computeIfPresent(code, (key, remaining) -> remaining - 1);
            combinations.computeIfAbsent(code, key -> new ArrayList<>()).add(a);
        }

        var counts = classCounts(combinations, c.plannedClasses());
        if (counts.isEmpty()) {
            for (var roster : combinations.values()) {
                for (var a : roster) issue(a.id(), "Chưa thể chia đủ số lớp cân bằng theo các tổ hợp.");
            }
        } else {
            place(c, combinations, counts, former);
        }
        store.sql().update("""
                UPDATE admission_campaigns SET status='PLACEMENT',placement_version=placement_version+1 WHERE id=?
                """, id);
        return get(id);
    }

    private void place(CampaignRow c, Map<String, List<Application>> combinations, Map<String, Integer> counts,
                       Map<String, ClassRow> former) {
        var buckets = new LinkedHashMap<String, Bucket>();
        var assignment = new HashMap<Long, String>();
        int number = 1;
        for (var entry : combinations.entrySet()) {
            String code = entry.getKey();
            int n = counts.get(code);
            var roster = entry.getValue();
            int base = roster.size() / n;
            for (int i = 0; i < n; i++) {
                String name = "10A" + number++;
                int target = base + (i < roster.size() % n ? 1 : 0);
                var bucket = new Bucket(name, code, target);
                buckets.put(name, bucket);
                var previous = former.get(name);
                Long teacher = previous != null && previous.combination().equals(code) ? previous.teacherId()
                        : existingTeacher(c.yearId(), name, code);
                store.sql().update("""
                        INSERT INTO admission_placement_classes(campaign_id,class_name,combination_code,teacher_id)
                        VALUES (?,?,?,?)
                        """, c.id(), name, code, teacher);
            }
            for (var a : roster) assignment.put(a.id(), code);
        }

        var groups = new LinkedHashMap<String, List<Application>>();
        for (var roster : combinations.values()) {
            for (var a : roster) {
                String key = a.togetherGroup() == null ? "student:" + a.id() : "group:" + a.togetherGroup();
                groups.computeIfAbsent(key, ignored -> new ArrayList<>()).add(a);
            }
        }
        // Include the unassigned members so a group cannot be accepted only in part.
        for (var row : store.applications(c.id())) {
            var a = row.application();
            if ("DA_NHAP_HOC".equals(a.status()) && a.togetherGroup() != null && !assignment.containsKey(a.id())) {
                groups.computeIfAbsent("group:" + a.togetherGroup(), ignored -> new ArrayList<>()).add(a);
            }
        }
        var ordered = new ArrayList<>(groups.values());
        ordered.sort(Comparator.<List<Application>, Boolean>comparing(g -> g.stream().noneMatch(a -> a.fixedClassName() != null))
                .thenComparing(Comparator.<List<Application>>comparingInt(List::size).reversed())
                .thenComparing(g -> g.getFirst(), PRIORITY));
        for (var group : ordered) {
            var codes = group.stream().map(a -> assignment.get(a.id())).distinct().toList();
            var fixed = group.stream().map(Application::fixedClassName).filter(Objects::nonNull).distinct().toList();
            if (fixed.size() > 1 || codes.size() != 1 || codes.getFirst() == null) {
                group.forEach(a -> issue(a.id(), "Nhóm xếp cùng lớp có nguyện vọng hoặc lớp cố định không tương thích."));
                continue;
            }
            String code = codes.getFirst();
            var source = combinations.get(code);
            double mean = source.stream().mapToDouble(a -> a.totalScore().doubleValue()).average().orElse(0);
            double maleRatio = (double) source.stream().filter(a -> a.gender().equals("MALE")).count() / source.size();
            double femaleRatio = (double) source.stream().filter(a -> a.gender().equals("FEMALE")).count() / source.size();
            var bucket = buckets.values().stream().filter(b -> b.code.equals(code)
                            && (fixed.isEmpty() || fixed.getFirst().equals(b.name))
                            && b.students.size() + group.size() <= b.target)
                    .min(Comparator.comparingDouble(b -> b.cost(group, mean, maleRatio, femaleRatio, c.diversify())))
                    .orElse(null);
            if (bucket == null) {
                group.forEach(a -> issue(a.id(), "Không còn lớp phù hợp với yêu cầu xếp lớp."));
                continue;
            }
            bucket.students.addAll(group);
            for (var a : group) assign(a.id(), bucket.code, bucket.name);
        }
    }

    private static boolean available(Map<String, Integer> quotas, String code) {
        return code != null && quotas.getOrDefault(code, 0) > 0;
    }

    private static Map<String, Integer> classCounts(Map<String, List<Application>> combinations, int classes) {
        int students = combinations.values().stream().mapToInt(List::size).sum();
        if (students < classes || students > classes * CLASS_CAP || combinations.size() > classes) return Map.of();
        int average = students / classes;
        for (int min = average; min >= Math.max(1, average - 2); min--) {
            int max = Math.min(CLASS_CAP, min + 2);
            var counts = new LinkedHashMap<String, Integer>();
            int remaining = classes;
            for (var e : combinations.entrySet()) {
                int lower = Math.ceilDiv(e.getValue().size(), max);
                if (lower > e.getValue().size() / min) {
                    remaining = -1;
                    break;
                }
                counts.put(e.getKey(), lower);
                remaining -= lower;
            }
            if (remaining < 0) continue;
            for (var e : combinations.entrySet()) {
                int available = e.getValue().size() / min - counts.get(e.getKey());
                int add = Math.min(remaining, available);
                counts.computeIfPresent(e.getKey(), (key, count) -> count + add);
                remaining -= add;
            }
            if (remaining == 0) return counts;
        }
        return Map.of();
    }

    private static final class Bucket {
        private final String name;
        private final String code;
        private final int target;
        private final List<Application> students = new ArrayList<>();

        private Bucket(String name, String code, int target) {
            this.name = name;
            this.code = code;
            this.target = target;
        }

        private double cost(List<Application> group, double mean, double maleRatio, double femaleRatio, boolean diversify) {
            int size = students.size() + group.size();
            double scoreDelta = java.util.stream.Stream.concat(students.stream(), group.stream())
                    .mapToDouble(a -> a.totalScore().doubleValue() - mean).sum();
            long males = java.util.stream.Stream.concat(students.stream(), group.stream())
                    .filter(a -> "MALE".equals(a.gender())).count();
            long females = java.util.stream.Stream.concat(students.stream(), group.stream())
                    .filter(a -> "FEMALE".equals(a.gender())).count();
            long feeders = diversify ? group.stream().mapToLong(a -> students.stream()
                    .filter(s -> s.middleSchool().equalsIgnoreCase(a.middleSchool())).count()).sum() : 0;
            return 5.0 * size / target + Math.abs(scoreDelta) / 12
                    + Math.abs(males - size * maleRatio) + Math.abs(females - size * femaleRatio) + feeders * 0.3;
        }
    }

    private Long existingTeacher(Long yearId, String name, String combo) {
        if (yearId == null) return null;
        return store.sql().query("""
                SELECT c.homeroom_teacher_id FROM classes c JOIN subject_combinations s ON s.id=c.combination_id
                WHERE c.academic_year_id=? AND c.name=? AND s.code=?
                """, (rs, n) -> rs.getObject(1, Long.class), yearId, name, combo).stream().findFirst().orElse(null);
    }

    private void issue(long id, String text) {
        store.sql().update("UPDATE admission_applications SET placement_issue=? WHERE id=?", text, id);
    }

    private void assign(long id, String code, String cls) {
        store.sql().update("""
                UPDATE admission_applications SET assigned_combination=?,class_name=?,placement_issue=NULL WHERE id=?
                """, code, cls, id);
    }

    @Transactional
    Placement edit(long id, EditPlacement change) {
        var c = store.campaign(id, true);
        draft(c, change.version());
        var classes = new HashMap<String, ClassRow>();
        for (var cls : store.classes(id)) classes.put(cls.name(), cls);
        var moved = new HashSet<Long>();
        for (var move : change.moves() == null ? List.<Move>of() : change.moves()) {
            if (move == null || !moved.add(move.applicationId())) throw invalid("INVALID_MOVE", "Hồ sơ điều chỉnh bị trùng.");
            var cls = classes.get(upper(move.className()));
            var a = store.application(id, move.applicationId()).application();
            if (cls == null || !"DA_NHAP_HOC".equals(a.status())
                    || !cls.combination().equals(a.firstChoice()) && !cls.combination().equals(a.secondChoice())
                    || a.fixedClassName() != null && !a.fixedClassName().equals(cls.name())) {
                throw invalid("INVALID_MOVE", "Lớp đích không phù hợp với tổ hợp hoặc ràng buộc của hồ sơ.");
            }
            assign(a.id(), cls.combination(), cls.name());
        }
        var homerooms = new HashSet<String>();
        for (var h : change.homerooms() == null ? List.<Homeroom>of() : change.homerooms()) {
            if (h == null || !classes.containsKey(upper(h.className())) || !homerooms.add(upper(h.className()))
                    || h.teacherId() != null && !validTeacher(h.teacherId())) {
                throw invalid("INVALID_HOMEROOM", "Lớp hoặc giáo viên chủ nhiệm không hợp lệ.");
            }
            store.sql().update("""
                    UPDATE admission_placement_classes SET teacher_id=? WHERE campaign_id=? AND class_name=?
                    """, h.teacherId(), id, upper(h.className()));
        }
        var check = view(c);
        if (check.classes().stream().anyMatch(k -> k.size() > CLASS_CAP) || exceedsQuotas(c.id())
                || violatesGroup(c.id())) {
            throw conflict("INVALID_PLACEMENT", "Điều chỉnh làm vượt sĩ số, chỉ tiêu hoặc tách nhóm phải xếp cùng lớp.");
        }
        store.sql().update("UPDATE admission_campaigns SET placement_version=placement_version+1 WHERE id=?", id);
        return get(id);
    }

    @Transactional
    Placement approve(long id, long version) {
        var c = store.campaign(id, true);
        draft(c, version);
        var view = view(c);
        if (!view.unassigned().isEmpty() || !view.blockers().isEmpty()) {
            throw conflict("INVALID_PLACEMENT", "Cần xử lý toàn bộ hồ sơ và điều kiện xếp lớp trước khi duyệt.");
        }
        store.sql().update("UPDATE admission_campaigns SET status='APPROVED' WHERE id=?", id);
        return get(id);
    }

    private Placement view(CampaignRow c) {
        if ("OPEN".equals(c.status())) return null;
        var applications = store.applications(c.id());
        var byClass = applications.stream().map(ApplicationRow::application).filter(a -> a.className() != null)
                .collect(java.util.stream.Collectors.groupingBy(Application::className));
        List<PlacementClass> classes = store.classes(c.id()).stream().map(cls -> {
            var roster = byClass.getOrDefault(cls.name(), List.of());
            BigDecimal average = roster.isEmpty() ? null : roster.stream().map(Application::totalScore)
                    .reduce(BigDecimal.ZERO, BigDecimal::add).divide(BigDecimal.valueOf(roster.size()), 2, RoundingMode.HALF_UP);
            return new PlacementClass(cls.name(), cls.combination(), cls.teacherId(), roster.size(),
                    (int) roster.stream().filter(a -> "MALE".equals(a.gender())).count(),
                    (int) roster.stream().filter(a -> "FEMALE".equals(a.gender())).count(),
                    average, roster.stream().map(Application::id).toList());
        }).toList();
        var unassigned = applications.stream().filter(a -> "DA_NHAP_HOC".equals(a.application().status())
                && a.application().className() == null).map(a -> new Unassigned(a.application().id(),
                Objects.requireNonNullElse(a.issue(), "Chưa xếp lớp."))).toList();
        var blockers = new ArrayList<String>();
        if (applications.stream().anyMatch(a -> "TRUNG_TUYEN".equals(a.application().status()))) {
            blockers.add("Còn hồ sơ chưa chốt nhập học.");
        }
        int enrolled = classes.stream().mapToInt(PlacementClass::size).sum() + unassigned.size();
        if (enrolled > c.quota()) blockers.add("Số nhập học vượt chỉ tiêu đợt.");
        if (enrolled > c.plannedClasses() * CLASS_CAP || classes.stream().anyMatch(k -> k.size() > CLASS_CAP)) {
            blockers.add("Số lớp dự kiến hoặc sĩ số lớp vượt giới hạn 45 học sinh/lớp.");
        }
        int largest = classes.stream().mapToInt(PlacementClass::size).max().orElse(0);
        int smallest = classes.stream().mapToInt(PlacementClass::size).min().orElse(0);
        if (classes.size() != c.plannedClasses() || smallest == 0) blockers.add("Chưa xếp đủ số lớp có học sinh.");
        if (largest - smallest > 2) blockers.add("Sĩ số giữa các lớp chênh quá 2 học sinh.");
        if (exceedsQuotas(c.id())) blockers.add("Còn tổ hợp vượt chỉ tiêu.");
        if (violatesGroup(c.id())) blockers.add("Có nhóm học sinh bị tách lớp.");
        String status = "PLACEMENT".equals(c.status()) ? "DRAFT" : c.status();
        return new Placement(c.version(), status, label(status), classes, unassigned, blockers);
    }

    private boolean exceedsQuotas(long id) {
        return Boolean.TRUE.equals(store.sql().queryForObject("""
                SELECT EXISTS(SELECT FROM admission_offers o JOIN admission_applications a
                  ON a.campaign_id=o.campaign_id AND a.assigned_combination=o.combination_code
                  WHERE o.campaign_id=? GROUP BY o.combination_code,o.quota HAVING count(*)>o.quota)
                """, Boolean.class, id));
    }

    private boolean violatesGroup(long id) {
        return Boolean.TRUE.equals(store.sql().queryForObject("""
                SELECT EXISTS(SELECT FROM admission_applications WHERE campaign_id=? AND together_group IS NOT NULL
                  AND status='DA_NHAP_HOC' GROUP BY together_group HAVING count(DISTINCT class_name)>1)
                """, Boolean.class, id));
    }

    boolean validTeacher(long id) {
        return Boolean.TRUE.equals(store.sql().queryForObject("""
                SELECT EXISTS(SELECT FROM users u JOIN user_role_scopes s ON s.user_id=u.id
                  WHERE u.id=? AND u.status='ACTIVE' AND s.role_id IN ('teacher','gv_bomon','gv_chunhiem'))
                """, Boolean.class, id));
    }

    static void draft(CampaignRow c, long version) {
        if (c.version() != version) throw conflict("STALE_VERSION", "Bản xếp lớp đã thay đổi. Tải lại dữ liệu.");
        if (!"PLACEMENT".equals(c.status())) throw conflict("PLACEMENT_NOT_DRAFT", "Cần bản xếp lớp đang ở trạng thái nháp.");
    }
}
