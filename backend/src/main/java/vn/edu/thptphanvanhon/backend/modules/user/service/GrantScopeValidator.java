package vn.edu.thptphanvanhon.backend.modules.user.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.organization.repository.DepartmentRepository;
import java.util.Set;
import java.util.List;
import java.util.Locale;
import org.springframework.data.domain.Sort;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.invalid;

@Service @RequiredArgsConstructor
public class GrantScopeValidator {
    private final DepartmentRepository departments;
    private final ClassEntityRepository classes;
    private final SubjectRepository subjects;
    private final StudentRepository students;
    public record GrantTarget(String id,String label) {}
    public List<GrantTarget> targets(String type,String query) {
        List<GrantTarget> values=switch(type) {
            case "DEPARTMENT" -> departments.findAll(Sort.by("name")).stream()
                    .map(d -> new GrantTarget(d.getId(),d.getName()+" · "+d.getCode())).toList();
            case "CLASS" -> classes.findAll(Sort.by("name")).stream()
                    .map(c -> new GrantTarget(c.getId().toString(),c.getName()+" · "+c.getAcademicYear().getName())).toList();
            case "SUBJECT" -> subjects.findAll(Sort.by("name")).stream()
                    .map(s -> new GrantTarget(s.getId(),s.getName()+" · "+s.getId())).toList();
            case "STUDENT" -> students.findAll(Sort.by("studentCode")).stream()
                    .map(s -> new GrantTarget(s.getId().toString(),s.getUser().getFullName()+" · "+s.getStudentCode())).toList();
            default -> throw invalid("Loại phạm vi không hợp lệ");
        };
        String search=query==null?"":query.trim().toLowerCase(Locale.ROOT);
        return values.stream().filter(v -> v.label().toLowerCase(Locale.ROOT).contains(search)
                || v.id().toLowerCase(Locale.ROOT).contains(search)).limit(100).toList();
    }
    public void validate(String role,String type,String id) {
        if(Set.of("admin","principal","giao_vu").contains(role) && !"GLOBAL".equals(type)) throw invalid("Vai trò quản lý toàn trường phải có phạm vi GLOBAL");
        if("gv_chunhiem".equals(role) && !Set.of("GLOBAL","CLASS").contains(type)) throw invalid("GVCN cần phạm vi lớp hoặc toàn trường kèm phân công lớp thực tế");
        if("GLOBAL".equals(type)) return;
        boolean exists;
        try { exists=switch(type) {
            case "DEPARTMENT" -> departments.existsById(id);
            case "CLASS" -> classes.existsById(Long.valueOf(id));
            case "SUBJECT" -> subjects.existsById(id);
            case "STUDENT" -> students.existsById(Long.valueOf(id));
            default -> false;
        }; } catch(NumberFormatException e) { throw invalid("Mã lớp/học sinh phải là ID số của hồ sơ"); }
        if(!exists) throw invalid("Đích phân quyền không tồn tại");
    }
}
