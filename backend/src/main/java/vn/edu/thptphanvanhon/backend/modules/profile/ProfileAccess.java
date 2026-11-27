package vn.edu.thptphanvanhon.backend.modules.profile;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Component
class ProfileAccess {
    private static final Set<String> DEPARTMENT_LEADS = Set.of("to_truong", "to_pho");
    private final AcademicAccess academic;

    ProfileAccess(AcademicAccess academic) {
        this.academic = academic;
    }

    record Students(boolean canRead, boolean schoolReader, boolean registrar, Set<Long> personal, Set<Long> classes) {
    }

    record StudentDetail(boolean basicOnly, boolean canEditContact, boolean canEditSchooling, boolean canViewSensitive) {
    }

    record Staff(boolean schoolReader, boolean schoolEditor, boolean self, Set<String> departments) {
        boolean canRead() {
            return schoolReader || self || !departments.isEmpty();
        }
    }

    Students students(UserPrincipal principal) {
        boolean registrar = academic.global(principal, "giao_vu");
        boolean schoolReader = academic.schoolReader(principal);
        boolean eligible = schoolReader || academic.role(principal, "student", "guardian", "gv_chunhiem", "gv_bomon", "teacher");
        return new Students(eligible, schoolReader, registrar, academic.personalStudents(principal),
                schoolReader ? Set.of() : academic.readableClasses(principal, null));
    }

    StudentDetail student(UserPrincipal principal, Students scope, Map<String, Object> row) {
        long id = ((Number) row.get("id")).longValue();
        Long classroom = (Long) row.get("class_id");
        boolean assigned = classroom != null && "STUDYING".equals(row.get("enrollment_status"))
                && scope.classes().contains(classroom);
        if (!scope.schoolReader() && !scope.personal().contains(id) && !assigned) {
            throw outside("Bạn không có quyền xem hồ sơ của học sinh này.");
        }
        boolean homeroom = classroom != null && "STUDYING".equals(row.get("enrollment_status"))
                && academic.homeroom(principal, classroom);
        return new StudentDetail(!scope.schoolReader() && !scope.personal().contains(id) && !homeroom,
                scope.registrar() || homeroom, scope.registrar(), scope.schoolReader() || homeroom);
    }

    Staff staff(UserPrincipal principal) {
        boolean schoolReader = academic.schoolReader(principal);
        boolean schoolEditor = academic.global(principal, "hieu_truong", "giao_vu");
        boolean self = academic.role(principal, "principal", "giao_vu", "giam_thi", "gv_chunhiem",
                "gv_bomon", "teacher", "to_truong", "to_pho", "van_phong", "thu_thu", "ke_toan", "y_te", "doan_truong");
        Set<String> departments = (principal.getGrants() == null ? List.<GrantDto>of()
                : principal.getGrants()).stream()
                .filter(grant -> DEPARTMENT_LEADS.contains(grant.getRoleId()) && "DEPARTMENT".equals(grant.getScopeType()))
                .map(grant -> grant.getScopeId()).collect(Collectors.toUnmodifiableSet());
        return new Staff(schoolReader, schoolEditor, self, departments);
    }

    static AppException outside(String message) {
        return new AppException(HttpStatus.FORBIDDEN, "PROFILE_FORBIDDEN", message);
    }
}
