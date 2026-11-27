package vn.edu.thptphanvanhon.backend.modules.academic;

import org.junit.jupiter.api.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.*;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.user.repository.GuardianStudentLinkRepository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.*;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AcademicAccessTest {
    ClassEntityRepository classes=mock(ClassEntityRepository.class);
    TeachingAssignmentRepository assignments=mock(TeachingAssignmentRepository.class);
    EnrollmentRepository enrollments=mock(EnrollmentRepository.class);
    GuardianStudentLinkRepository links=mock(GuardianStudentLinkRepository.class);
    SubjectRepository subjects=mock(SubjectRepository.class);
    AcademicAccess access=new AcademicAccess(classes,assignments,enrollments,links,subjects);
    UserPrincipal p(String role,String scope,String id) { return UserPrincipal.builder().id(7L).grants(List.of(new GrantDto(role,scope,id))).build(); }
    AcademicYear year=AcademicYear.builder().id(1L).build();
    ClassEntity schoolClass=ClassEntity.builder().id(10L).academicYear(year).homeroomTeacher(User.builder().id(7L).build()).build();
    @Test void technicalAdminCannotReadChildOrManageAcademicData() {
        assertThrows(AppException.class,() -> access.readStudent(p("admin","GLOBAL","*"),99L,1L));
        assertThrows(AppException.class,() -> access.manage(p("admin","GLOBAL","*")));
    }
    @Test void globalAcademicManagerCanReadAndManage() {
        assertDoesNotThrow(() -> access.readStudent(p("principal","GLOBAL","*"),99L,1L));
        assertDoesNotThrow(() -> access.manage(p("giao_vu","GLOBAL","*")));
        assertThrows(AppException.class,() -> access.manage(p("principal","CLASS","10")));
    }
    @Test void homeroomRequiresActualAssignmentAndMatchingScope() {
        when(classes.findByHomeroomTeacherId(7L)).thenReturn(List.of(schoolClass));
        when(enrollments.findByStudentId(99L)).thenReturn(List.of(Enrollment.builder().academicYear(year).classEntity(schoolClass).build()));
        assertDoesNotThrow(() -> access.readStudent(p("gv_chunhiem","CLASS","10"),99L,1L));
        assertThrows(AppException.class,() -> access.readStudent(p("gv_chunhiem","CLASS","11"),99L,1L));
        assertThrows(AppException.class,() -> access.readStudent(p("gv_chunhiem","CLASS","10"),99L,2L));
    }
    @Test void teacherCannotUseSubjectScopeToReadUnassignedClass() {
        when(assignments.findByTeacherId(7L)).thenReturn(List.of(TeachingAssignment.builder().classEntity(schoolClass).academicYear(year).subject(Subject.builder().id("TOAN").build()).build()));
        var other=ClassEntity.builder().id(11L).academicYear(year).build();
        when(enrollments.findByStudentId(99L)).thenReturn(List.of(Enrollment.builder().academicYear(year).classEntity(other).build()));
        assertThrows(AppException.class,() -> access.readStudent(p("gv_bomon","SUBJECT","TOAN"),99L,1L));
        assertThrows(AppException.class,() -> access.teachSubject(p("gv_bomon","SUBJECT","VAN"),10L,"TOAN",1L));
    }
    @Test void guardianOnlyGetsVerifiedChildrenAndStudentOnlySelf() {
        when(links.findByGuardianUserIdAndStatus(7L,"VERIFIED")).thenReturn(List.of(GuardianStudentLink.builder().student(User.builder().id(99L).build()).build()));
        assertDoesNotThrow(() -> access.readStudent(p("guardian","GLOBAL","*"),99L,1L));
        assertThrows(AppException.class,() -> access.readStudent(p("guardian","GLOBAL","*"),100L,1L));
        assertDoesNotThrow(() -> access.readStudent(p("student","GLOBAL","*"),7L,1L));
        assertThrows(AppException.class,() -> access.readStudent(p("student","GLOBAL","*"),99L,1L));
    }
    @Test void subjectTeacherCannotMarkAttendanceAndParentCannotReview() {
        when(classes.findById(10L)).thenReturn(Optional.of(schoolClass));
        assertThrows(AppException.class,() -> access.attendanceClass(p("gv_bomon","CLASS","10"),10L));
        assertThrows(AppException.class,() -> access.attendanceClass(p("guardian","GLOBAL","*"),10L));
        assertDoesNotThrow(() -> access.attendanceClass(p("gv_chunhiem","CLASS","10"),10L));
    }
    @Test void departmentGrantStillRequiresOwnTeachingAssignmentAndSubjectDepartment() {
        var subject=Subject.builder().id("TOAN").department(vn.edu.thptphanvanhon.backend.modules.organization.entity.Department.builder().id("TO_TOAN").build()).build();
        when(subjects.findById("TOAN")).thenReturn(Optional.of(subject));
        when(assignments.findByTeacherId(7L)).thenReturn(List.of(TeachingAssignment.builder().classEntity(schoolClass).academicYear(year).subject(subject).build()));
        assertTrue(access.teaches(p("gv_bomon","DEPARTMENT","TO_TOAN"),10L,"TOAN",1L));
        assertFalse(access.teaches(p("gv_bomon","DEPARTMENT","TO_VAN"),10L,"TOAN",1L));
        assertFalse(access.teaches(p("gv_bomon","DEPARTMENT","TO_TOAN"),11L,"TOAN",1L));
    }
    @Test void principalAliasesRequireGlobalGrantAndErrorsDescribeTheOperation() {
        assertTrue(access.schoolReader(p("hieu_truong","GLOBAL","*")));
        assertTrue(access.schoolReader(p("pho_hieu_truong","GLOBAL","*")));
        assertFalse(access.schoolReader(p("pho_hieu_truong","DOMAIN","CHUYEN_MON")));
        assertTrue(access.role(p("hieu_truong","GLOBAL","*"),"principal"));

        var student = assertThrows(AppException.class,
                () -> access.readStudent(p("student","SELF","self"),99L,1L));
        assertTrue(student.getMessage().contains("học sinh này"));
        assertFalse(student.getMessage().contains("quản trị kỹ thuật"));

        var admin = assertThrows(AppException.class, () -> access.readStudent(p("admin","GLOBAL","*"),99L,1L));
        assertTrue(admin.getMessage().contains("quản trị kỹ thuật"));
    }
}
