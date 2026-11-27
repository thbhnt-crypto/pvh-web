package vn.edu.thptphanvanhon.backend.modules.reporting;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import vn.edu.thptphanvanhon.backend.modules.reporting.service.TeacherWorkloadService;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.AcademicYearRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class TeacherWorkloadTest {
 @Test void missingTargetNeverBecomesUnderloadedAndMinuteBoundaryKeepsItsSign() {
  assertEquals("UNCONFIGURED",TeacherWorkloadService.compare(0,null,null).status());
  assertEquals("ON_TARGET",TeacherWorkloadService.compare(90,new BigDecimal("2"),45).status());
  assertEquals("UNDER",TeacherWorkloadService.compare(45,new BigDecimal("2"),45).status());
  assertEquals("OVER",TeacherWorkloadService.compare(135,new BigDecimal("2"),45).status());
  var minuteShort=TeacherWorkloadService.compare(239,BigDecimal.ONE,240); assertEquals("UNDER",minuteShort.status()); assertTrue(minuteShort.difference().signum()<0); assertEquals(new BigDecimal("0.996"),minuteShort.equivalentPeriods());
  assertEquals("ON_TARGET",TeacherWorkloadService.compare(0,BigDecimal.ZERO,45).status());
 }
 @Test void unauthorizedActorCannotWriteOrClearTarget() {
  var jdbc=mock(NamedParameterJdbcTemplate.class); var access=mock(AcademicAccess.class); var years=mock(AcademicYearRepository.class); var users=mock(UserRepository.class); var audit=mock(AuditService.class);
  var service=new TeacherWorkloadService(jdbc,access,years,users,audit); var actor=UserPrincipal.builder().id(10L).build(); doThrow(AppException.class).when(access).manage(actor);
  assertThrows(AppException.class,() -> service.save(1L,2L,new TeacherWorkloadService.TargetInput(BigDecimal.ONE,45,0),actor));
  assertThrows(AppException.class,() -> service.clear(1L,2L,1,actor)); verifyNoInteractions(jdbc,years,users,audit);
 }
}
