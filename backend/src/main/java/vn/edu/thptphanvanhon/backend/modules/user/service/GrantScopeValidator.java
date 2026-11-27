package vn.edu.thptphanvanhon.backend.modules.user.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.ClassEntityRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.StudentRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.SubjectRepository;
import vn.edu.thptphanvanhon.backend.modules.organization.repository.DepartmentRepository;

import java.util.List;
import java.util.Locale;
import java.util.Set;

import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;

@Service
@RequiredArgsConstructor
public class GrantScopeValidator {
    private static final List<GrantTarget> GRADES = List.of(new GrantTarget("10", "Khối 10"),
            new GrantTarget("11", "Khối 11"), new GrantTarget("12", "Khối 12"));
    private static final List<GrantTarget> DOMAINS = List.of(new GrantTarget("CHUYEN_MON", "Chuyên môn"),
            new GrantTarget("CSVC", "Cơ sở vật chất"), new GrantTarget("NE_NEP", "Nề nếp"));
    private static final GrantTarget SELF = new GrantTarget("self", "Hồ sơ của chính tài khoản");
    private final DepartmentRepository departments;
    private final ClassEntityRepository classes;
    private final SubjectRepository subjects;
    private final StudentRepository students;

    public record GrantTarget(String id, String label) {
    }

    public List<GrantTarget> targets(String type, String query) {
        List<GrantTarget> values = switch (type) {
            case "DEPARTMENT" -> departments.findAll(Sort.by("name")).stream()
                    .map(d -> new GrantTarget(d.getId(), d.getName() + " · " + d.getCode())).toList();
            case "CLASS" -> classes.findAll(Sort.by("name")).stream()
                    .map(c -> new GrantTarget(c.getId().toString(), c.getName() + " · " + c.getAcademicYear().getName())).toList();
            case "SUBJECT" -> subjects.findAll(Sort.by("name")).stream()
                    .map(s -> new GrantTarget(s.getId(), s.getName() + " · " + s.getId())).toList();
            case "STUDENT" -> students.findAll(Sort.by("studentCode")).stream()
                    .map(s -> new GrantTarget(s.getId().toString(), s.getUser().getFullName() + " · " + s.getStudentCode())).toList();
            case "GRADE" -> GRADES;
            case "SELF" -> List.of(SELF);
            case "DOMAIN" -> DOMAINS;
            default -> throw invalid("Loại phạm vi không hợp lệ");
        };
        String search = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        return values.stream().filter(v -> v.label().toLowerCase(Locale.ROOT).contains(search)
                || v.id().toLowerCase(Locale.ROOT).contains(search)).limit(100).toList();
    }

    public void validate(String role, String type, String id) {
        if (Set.of("admin", "principal", "giao_vu", "hieu_truong", "ke_toan", "y_te").contains(role)
                && !"GLOBAL".equals(type)) {
            throw invalid("Vai trò quản lý toàn trường phải có phạm vi GLOBAL");
        }
        if ("pho_hieu_truong".equals(role) && !Set.of("GLOBAL", "DOMAIN").contains(type)) {
            throw invalid("Phó hiệu trưởng cần phạm vi toàn trường hoặc theo mảng");
        }
        if ("DOMAIN".equals(type) && !"pho_hieu_truong".equals(role)) {
            throw invalid("Phạm vi theo mảng dành cho phó hiệu trưởng");
        }
        if (Set.of("to_truong", "to_pho").contains(role) && !"DEPARTMENT".equals(type)) {
            throw invalid("Tổ trưởng và tổ phó cần phạm vi tổ chuyên môn");
        }
        if ("gv_chunhiem".equals(role) && !Set.of("GLOBAL", "CLASS", "GRADE").contains(type)) {
            throw invalid("GVCN cần phạm vi lớp, khối hoặc toàn trường kèm phân công lớp thực tế");
        }
        if ("GLOBAL".equals(type)) {
            return;
        }
        boolean exists;
        try {
            exists = switch (type) {
                case "DEPARTMENT" -> departments.existsById(id);
                case "CLASS" -> classes.existsById(Long.valueOf(id));
                case "SUBJECT" -> subjects.existsById(id);
                case "STUDENT" -> students.existsById(Long.valueOf(id));
                case "GRADE" -> GRADES.stream().anyMatch(target -> target.id().equals(id));
                case "SELF" -> SELF.id().equals(id);
                case "DOMAIN" -> DOMAINS.stream().anyMatch(target -> target.id().equals(id));
                default -> false;
            };
        } catch (NumberFormatException failure) {
            throw invalid("Mã lớp/học sinh phải là ID số của hồ sơ");
        }
        if (!exists) {
            throw invalid("Đích phân quyền không tồn tại");
        }
    }
}
