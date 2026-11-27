package vn.edu.thptphanvanhon.backend.modules.academic.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;
import vn.edu.thptphanvanhon.backend.modules.user.repository.GuardianStudentLinkRepository;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AcademicAccess {
    private final ClassEntityRepository classes;
    private final TeachingAssignmentRepository assignments;
    private final EnrollmentRepository enrollments;
    private final GuardianStudentLinkRepository links;
    private final SubjectRepository subjects;

    public UserPrincipal principal(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof UserPrincipal p))
            throw new AppException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Chưa đăng nhập");
        return p;
    }

    public boolean role(UserPrincipal p, String... roles) {
        return p.getGrants() != null && p.getGrants().stream().anyMatch(g -> matchesRole(g, roles));
    }

    public boolean global(UserPrincipal p, String... roles) {
        return p.getGrants() != null && p.getGrants().stream().anyMatch(g ->
                matchesRole(g, roles) && "GLOBAL".equals(g.getScopeType()) && "*".equals(g.getScopeId()));
    }

    private boolean matchesRole(GrantDto grant, String... roles) {
        List<String> expected = List.of(roles);
        return expected.contains(grant.getRoleId()) || expected.contains("principal")
                && List.of("hieu_truong", "pho_hieu_truong").contains(grant.getRoleId());
    }

    public void manage(UserPrincipal p) {
        if (!schoolReader(p)) deny(p, "Bạn không có quyền quản lý học vụ toàn trường.");
    }

    public boolean schoolReader(UserPrincipal p) { return global(p, "principal", "giao_vu"); }

    private boolean matches(GrantDto g, Long classId, String subjectId) {
        return ("GLOBAL".equals(g.getScopeType()) && "*".equals(g.getScopeId()))
            || ("CLASS".equals(g.getScopeType()) && classId.toString().equals(g.getScopeId()))
            || ("GRADE".equals(g.getScopeType()) && classes.findById(classId)
                    .filter(c -> Integer.toString(c.getGradeLevel()).equals(g.getScopeId())).isPresent())
            || ("SUBJECT".equals(g.getScopeType()) && Objects.equals(subjectId, g.getScopeId()))
            || ("DEPARTMENT".equals(g.getScopeType()) && subjectId != null && subjects.findById(subjectId)
                .filter(s -> s.getDepartment() != null && matchesDepartmentScope(g.getScopeId(), s.getDepartment().getId())).isPresent());
    }

    private static boolean matchesDepartmentScope(String grantedScope, String subjectDeptId) {
        if (Objects.equals(grantedScope, subjectDeptId)) {
            return true;
        }
        if ("TO_TOAN_TIN".equals(grantedScope)) {
            return "TO_TOAN".equals(subjectDeptId) || "TO_TIN_HOC".equals(subjectDeptId);
        }
        if ("TO_LY_HOA_SINH".equals(grantedScope)) {
            return "TO_LY_CONG_NGHE".equals(subjectDeptId) || "TO_HOA_SINH".equals(subjectDeptId);
        }
        if ("TO_SU_DIA_CD".equals(grantedScope)) {
            return "TO_SU_DIA_KTPL".equals(subjectDeptId);
        }
        return false;
    }

    public Set<Long> readableClasses(UserPrincipal p, Long yearId) {
        Set<Long> ids = new HashSet<>();
        if (p.getGrants() == null) return ids;
        for (var c : classes.findByHomeroomTeacherId(p.getId())) {
            if ((yearId == null || yearId.equals(c.getAcademicYear().getId())) && p.getGrants().stream()
                    .anyMatch(g -> "gv_chunhiem".equals(g.getRoleId()) && matches(g, c.getId(), null))) ids.add(c.getId());
        }
        for (var a : assignments.findByTeacherId(p.getId())) {
            if ((yearId == null || yearId.equals(a.getAcademicYear().getId())) && p.getGrants().stream()
                    .anyMatch(g -> List.of("teacher", "gv_bomon").contains(g.getRoleId())
                            && matches(g, a.getClassEntity().getId(), a.getSubject().getId()))) ids.add(a.getClassEntity().getId());
        }
        return ids;
    }

    public Set<Long> personalStudents(UserPrincipal p) {
        Set<Long> ids = new HashSet<>();
        if (role(p, "student")) ids.add(p.getId());
        if (role(p, "guardian")) links.findByGuardianUserIdAndStatus(p.getId(), "VERIFIED")
                .forEach(l -> ids.add(l.getStudent().getId()));
        return ids;
    }

    public void readStudent(UserPrincipal p, Long studentId, Long yearId) {
        if (schoolReader(p) || personalStudents(p).contains(studentId)) return;
        Set<Long> visible = readableClasses(p, yearId);
        if (enrollments.findByStudentId(studentId).stream().anyMatch(e ->
                "STUDYING".equals(e.getStatus()) && (yearId == null || yearId.equals(e.getAcademicYear().getId()))
                        && visible.contains(e.getClassEntity().getId()))) return;
        deny(p, "Bạn không có quyền xem hồ sơ của học sinh này.");
    }

    public void attendanceClass(UserPrincipal p, Long classId) {
        if (global(p, "principal", "giam_thi")) return;
        var c = classes.findById(classId).orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "CLASS_NOT_FOUND", "Không tìm thấy lớp"));
        if (c.getHomeroomTeacher() != null && c.getHomeroomTeacher().getId().equals(p.getId())
                && p.getGrants() != null && p.getGrants().stream().anyMatch(g ->
                "gv_chunhiem".equals(g.getRoleId()) && matches(g, classId, null))) return;
        deny(p, "Bạn không có quyền điểm danh lớp này.");
    }

    public void teachSubject(UserPrincipal p, Long classId, String subjectId, Long termId) {
        if (schoolReader(p)) return;
        if (teaches(p,classId,subjectId,termId)) return;
        deny(p, "Bạn chưa được phân công dạy môn này ở lớp và học kỳ đã chọn.");
    }

    public boolean teaches(UserPrincipal p, Long classId, String subjectId, Long termId) {
        if (p.getGrants() != null && assignments.findByTeacherId(p.getId()).stream().anyMatch(a ->
                a.getClassEntity().getId().equals(classId) && a.getSubject().getId().equals(subjectId)
                && (a.getTerm() == null || a.getTerm().getId().equals(termId)) && p.getGrants().stream().anyMatch(g ->
                List.of("teacher", "gv_bomon").contains(g.getRoleId()) && matches(g, classId, subjectId)))) return true;
        return false;
    }

    public boolean homeroom(UserPrincipal p,Long classId) {
        return classes.findByHomeroomTeacherId(p.getId()).stream().anyMatch(c -> c.getId().equals(classId)
            && p.getGrants()!=null && p.getGrants().stream().anyMatch(g -> "gv_chunhiem".equals(g.getRoleId()) && matches(g,classId,null)));
    }

    public boolean canReadSubject(UserPrincipal p,Long studentId,Long classId,String subjectId,Long termId) {
        return schoolReader(p) || personalStudents(p).contains(studentId) || homeroom(p,classId) || teaches(p,classId,subjectId,termId);
    }

    public static void denied() {
        throw new AppException(HttpStatus.FORBIDDEN, "FORBIDDEN_STUDENT_RECORD",
                "Vai trò hoặc phạm vi học vụ của bạn không cho phép thực hiện thao tác này.");
    }

    private void deny(UserPrincipal principal, String message) {
        if (role(principal, "admin") && principal.getGrants().stream().allMatch(grant -> "admin".equals(grant.getRoleId()))) {
            message = "Tài khoản quản trị kỹ thuật cần được cấp vai trò học vụ để truy cập dữ liệu học tập.";
        }
        throw new AppException(HttpStatus.FORBIDDEN, "FORBIDDEN_STUDENT_RECORD", message);
    }
}
