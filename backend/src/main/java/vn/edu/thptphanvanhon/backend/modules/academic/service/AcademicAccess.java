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
        return p.getGrants() != null && p.getGrants().stream().anyMatch(g -> List.of(roles).contains(g.getRoleId()));
    }

    public boolean global(UserPrincipal p, String... roles) {
        return p.getGrants() != null && p.getGrants().stream().anyMatch(g ->
                List.of(roles).contains(g.getRoleId()) && "GLOBAL".equals(g.getScopeType()) && "*".equals(g.getScopeId()));
    }

    public void manage(UserPrincipal p) {
        if (!global(p, "principal", "giao_vu")) denied();
    }

    public boolean schoolReader(UserPrincipal p) { return global(p, "principal", "giao_vu"); }

    private boolean matches(GrantDto g, Long classId, String subjectId) {
        return ("GLOBAL".equals(g.getScopeType()) && "*".equals(g.getScopeId()))
            || ("CLASS".equals(g.getScopeType()) && classId.toString().equals(g.getScopeId()))
            || ("SUBJECT".equals(g.getScopeType()) && Objects.equals(subjectId, g.getScopeId()))
            || ("DEPARTMENT".equals(g.getScopeType()) && subjectId != null && subjects.findById(subjectId)
                .filter(s -> s.getDepartment()!=null && g.getScopeId().equals(s.getDepartment().getId())).isPresent());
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
        denied();
    }

    public void attendanceClass(UserPrincipal p, Long classId) {
        if (global(p, "principal", "giam_thi")) return;
        var c = classes.findById(classId).orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "CLASS_NOT_FOUND", "Không tìm thấy lớp"));
        if (c.getHomeroomTeacher() != null && c.getHomeroomTeacher().getId().equals(p.getId())
                && p.getGrants() != null && p.getGrants().stream().anyMatch(g ->
                "gv_chunhiem".equals(g.getRoleId()) && matches(g, classId, null))) return;
        denied();
    }

    public void teachSubject(UserPrincipal p, Long classId, String subjectId, Long termId) {
        if (schoolReader(p)) return;
        if (teaches(p,classId,subjectId,termId)) return;
        denied();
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
                "Phân quyền quản trị kỹ thuật không bao gồm quyền truy cập dữ liệu học tập cá nhân. Cần vai trò và phạm vi học vụ phù hợp.");
    }
}
