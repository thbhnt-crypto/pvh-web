package vn.edu.thptphanvanhon.backend.modules.ai;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.AcademicYear;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.ClassEntity;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Enrollment;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.ClassEntityRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.EnrollmentRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.SubjectRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.TeachingAssignmentRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService;
import vn.edu.thptphanvanhon.backend.modules.grading.dto.GradeDtos.StudentGrades;
import vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService;
import vn.edu.thptphanvanhon.backend.modules.grading.service.ScheduleService;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;
import vn.edu.thptphanvanhon.backend.modules.user.entity.GuardianStudentLink;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.repository.GuardianStudentLinkRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static vn.edu.thptphanvanhon.backend.modules.ai.PersonalToolsService.Tool.*;

class PersonalToolsSecurityTest {
    final EnrollmentRepository enrollments = mock(EnrollmentRepository.class);
    final GuardianStudentLinkRepository links = mock(GuardianStudentLinkRepository.class);
    final AcademicAccess access = new AcademicAccess(mock(ClassEntityRepository.class),
            mock(TeachingAssignmentRepository.class), enrollments, links, mock(SubjectRepository.class));
    final GradeService grades = mock(GradeService.class);
    final AttendanceService attendance = mock(AttendanceService.class);
    final ScheduleService schedules = mock(ScheduleService.class);
    final PersonalToolsService tools = new PersonalToolsService(access, grades, attendance, schedules, enrollments);
    final UserPrincipal guardian = principal("guardian");
    final LocalDate date = LocalDate.of(2026, 11, 11);

    UserPrincipal principal(String role) {
        return UserPrincipal.builder().id(7L).grants(List.of(new GrantDto(role, "GLOBAL", "*"))).build();
    }

    PersonalToolsService.Request request(PersonalToolsService.Tool tool, Long studentId) {
        return new PersonalToolsService.Request(tool, studentId, 2L, 1L, date, date, null, null);
    }

    void verified() {
        when(links.findByGuardianUserIdAndStatus(7L, "VERIFIED")).thenReturn(List.of(
                GuardianStudentLink.builder().student(User.builder().id(99L).build()).build()));
    }

    @Test void anonymousRequestCannotReachPersonalServices() {
        var controller = new PersonalToolsController(tools, access);
        assertThrows(AppException.class, () -> controller.execute(request(GRADES, 99L), null));
        verifyNoInteractions(grades, attendance, schedules);
    }

    @Test void verifiedGuardianUsesExistingGradeServiceAndRevocationBlocksNextCall() {
        verified();
        var expected = new StudentGrades(99L, 2L, "formula", List.of());
        when(grades.studentGrades(99L, 2L, guardian)).thenReturn(expected);
        assertSame(expected, tools.execute(request(GRADES, 99L), guardian).result());
        when(links.findByGuardianUserIdAndStatus(7L, "VERIFIED")).thenReturn(List.of());
        assertThrows(AppException.class, () -> tools.execute(request(GRADES, 99L), guardian));
        verify(grades, times(1)).studentGrades(99L, 2L, guardian);
    }

    @Test void foreignChildTechnicalAdminAndOtherStudentAreDeniedForEveryTool() {
        verified();
        for (var tool : PersonalToolsService.Tool.values()) {
            assertThrows(AppException.class, () -> tools.execute(request(tool, 100L), guardian));
            assertThrows(AppException.class, () -> tools.execute(request(tool, 99L), principal("admin")));
            assertThrows(AppException.class, () -> tools.execute(request(tool, 99L), principal("student")));
        }
        verifyNoInteractions(grades, attendance, schedules);
    }

    @Test void revocationDuringReadWithholdsResult() {
        var verified = new AtomicBoolean(true);
        when(links.findByGuardianUserIdAndStatus(7L, "VERIFIED")).thenAnswer(call -> verified.get()
                ? List.of(GuardianStudentLink.builder().student(User.builder().id(99L).build()).build()) : List.of());
        when(grades.studentGrades(99L, 2L, guardian)).thenAnswer(call -> {
            verified.set(false);
            return new StudentGrades(99L, 2L, "formula", List.of());
        });
        assertThrows(AppException.class, () -> tools.execute(request(GRADES, 99L), guardian));
    }

    @Test void scheduleUsesSelectedChildEnrollmentAndVietnamDayBoundaries() {
        verified();
        when(enrollments.findByStudentIdAndAcademicYearId(99L, 1L)).thenReturn(Optional.of(
                Enrollment.builder().academicYear(AcademicYear.builder().id(1L).build())
                        .classEntity(ClassEntity.builder().id(10L).build()).build()));
        when(schedules.list(eq("teaching"), eq(10L), any(), any(), eq(1), eq(20), eq(guardian)))
                .thenReturn(Page.empty());
        var response = tools.execute(request(SCHEDULE, 99L), guardian);
        assertEquals(SCHEDULE, response.tool());
        verify(schedules).list("teaching", 10L, java.time.Instant.parse("2026-11-10T17:00:00Z"),
                java.time.Instant.parse("2026-11-11T16:59:59.999999999Z"), 1, 20, guardian);
    }

    @Test void attendanceStaysFilteredToSelectedChildAndInvalidPeriodIsRejected() {
        verified();
        tools.execute(request(ATTENDANCE, 99L), guardian);
        verify(attendance).records(null, 99L, date, date, null, 1, 20, guardian);
        var invalid = new PersonalToolsService.Request(ATTENDANCE, 99L, null, null,
                date, date.minusDays(1), null, null);
        assertThrows(AppException.class, () -> tools.execute(invalid, guardian));
        verifyNoMoreInteractions(attendance);
    }
}
