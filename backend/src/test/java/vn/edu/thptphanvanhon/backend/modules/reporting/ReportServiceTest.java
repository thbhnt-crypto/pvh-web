package vn.edu.thptphanvanhon.backend.modules.reporting;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import vn.edu.thptphanvanhon.backend.modules.reporting.service.ReportService;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.user.repository.*;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.SchoolScheduleRepository;
import vn.edu.thptphanvanhon.backend.core.audit.AuditLogRepository;
import vn.edu.thptphanvanhon.backend.modules.notification.repository.MailDeliveryRepository;
import vn.edu.thptphanvanhon.backend.modules.notification.service.NotificationService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.util.List;
import java.math.BigDecimal;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import vn.edu.thptphanvanhon.backend.core.audit.AuditLog;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;
class ReportServiceTest {
 @Test void principalSummaryRejectsOtherRolesBeforeReadingData() {
  var jdbc=mock(NamedParameterJdbcTemplate.class); var classes=mock(ClassEntityRepository.class);
  var access=new AcademicAccess(classes,mock(TeachingAssignmentRepository.class),mock(EnrollmentRepository.class),mock(GuardianStudentLinkRepository.class),mock(SubjectRepository.class));
  var terms=mock(TermRepository.class);
  var service=new ReportService(jdbc,access,mock(AcademicYearRepository.class),terms,classes,mock(UserRepository.class),mock(SchoolScheduleRepository.class),mock(AuditLogRepository.class),mock(MailDeliveryRepository.class),mock(NotificationService.class));
  for(String role:List.of("admin","giao_vu","teacher","student","guardian")) {
   var p=UserPrincipal.builder().id(10L).grants(List.of(new GrantDto(role,"GLOBAL","*"))).build();
   assertEquals(403,assertThrows(AppException.class,() -> service.schoolSummary(1L,p)).getStatus().value());
  }
  var scoped=UserPrincipal.builder().id(11L).grants(List.of(new GrantDto("principal","CLASS","1"))).build();
  assertEquals(403,assertThrows(AppException.class,() -> service.schoolSummary(1L,scoped)).getStatus().value());
  verifyNoInteractions(jdbc,terms);
 }
 @Test void technicalAdminCannotQueryAcademicReport() {
  var classes=mock(ClassEntityRepository.class); var access=new AcademicAccess(classes,mock(TeachingAssignmentRepository.class),mock(EnrollmentRepository.class),mock(GuardianStudentLinkRepository.class),mock(SubjectRepository.class)); var jdbc=mock(NamedParameterJdbcTemplate.class);
  var service=new ReportService(jdbc,access,mock(AcademicYearRepository.class),mock(TermRepository.class),classes,mock(UserRepository.class),mock(SchoolScheduleRepository.class),mock(AuditLogRepository.class),mock(MailDeliveryRepository.class),mock(NotificationService.class));
  var admin=UserPrincipal.builder().id(10L).grants(List.of(new GrantDto("admin","GLOBAL","*"))).build();
  assertThrows(AppException.class,() -> service.academic(1L,null,null,null,admin)); assertThrows(AppException.class,() -> service.quality(1L,null,null,null,1,20,admin)); verifyNoInteractions(jdbc);
 }
 @Test void demoBandsHaveExplicitBoundariesAndMissingScores() { assertEquals("CHUA_CO_DIEM",ReportService.classification(null)); assertEquals("TOT",ReportService.classification(new BigDecimal("8.0"))); assertEquals("KHA",ReportService.classification(new BigDecimal("6.5"))); assertEquals("DAT",ReportService.classification(new BigDecimal("5.0"))); assertEquals("CAN_CO_GANG",ReportService.classification(new BigDecimal("4.9"))); }
 @Test @SuppressWarnings("unchecked") void auditDetailsPreserveAcademicPrivacyForTechnicalAdmin() {
  var classes=mock(ClassEntityRepository.class); var access=new AcademicAccess(classes,mock(TeachingAssignmentRepository.class),mock(EnrollmentRepository.class),mock(GuardianStudentLinkRepository.class),mock(SubjectRepository.class)); var logs=mock(AuditLogRepository.class);
  var service=new ReportService(mock(NamedParameterJdbcTemplate.class),access,mock(AcademicYearRepository.class),mock(TermRepository.class),classes,mock(UserRepository.class),mock(SchoolScheduleRepository.class),logs,mock(MailDeliveryRepository.class),mock(NotificationService.class));
  var log=AuditLog.builder().id(1L).resourceType("GRADING").actorRole("principal").clientIp("127.0.0.1").payload("{\"before\":{\"value\":8},\"after\":{\"value\":9}}").build();
  when(logs.findAll(any(Specification.class),any(Pageable.class))).thenReturn(new PageImpl<>(List.of(log)));
  var admin=UserPrincipal.builder().id(10L).grants(List.of(new GrantDto("admin","GLOBAL","*"))).build(); var principal=UserPrincipal.builder().id(11L).grants(List.of(new GrantDto("principal","GLOBAL","*"))).build();
  var technical=service.audit(null,null,1,20,admin).getContent().getFirst(); assertNull(technical.payload()); assertTrue(technical.payloadRestricted()); assertEquals("127.0.0.1",technical.clientIp());
  var school=service.audit(null,null,1,20,principal).getContent().getFirst(); assertEquals(log.getPayload(),school.payload()); assertFalse(school.payloadRestricted());
  log.setResourceType("USER"); assertEquals(log.getPayload(),service.audit(null,null,1,20,admin).getContent().getFirst().payload());
  var student=UserPrincipal.builder().id(12L).grants(List.of(new GrantDto("student","STUDENT","12"))).build(); assertThrows(AppException.class,() -> service.audit(null,null,1,20,student));
 }
}
