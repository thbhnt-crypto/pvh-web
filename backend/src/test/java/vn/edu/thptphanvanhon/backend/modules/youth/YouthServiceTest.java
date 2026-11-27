package vn.edu.thptphanvanhon.backend.modules.youth;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.thptphanvanhon.backend.modules.youth.service.YouthService;
import vn.edu.thptphanvanhon.backend.modules.youth.repository.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.*;
import vn.edu.thptphanvanhon.backend.modules.youth.dto.YouthDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.*;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.*;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
@ExtendWith(MockitoExtension.class)
class YouthServiceTest {
 @Mock YouthBranchRepository branches; @Mock YouthMemberRepository members; @Mock YouthActivityRepository activities; @Mock ActivityAttendanceRepository attendance;
 @Mock EmulationLogRepository logs; @Mock HonorPeriodRepository honors; @Mock HonorNomineeRepository nominees; @Mock AchievementRepository achievements; @Mock AcademicYearRepository years; @Mock ClassEntityRepository classes; @Mock EnrollmentRepository enrollments; @Mock StudentRepository students; @Mock UserRepository users;
 @Mock AcademicAccess access; @Mock AuditService audit; @Mock OutboxService outbox; @Mock AuditLogRepository audits; @InjectMocks YouthService service;
 final UserPrincipal actor=UserPrincipal.builder().id(10L).build();
 @Test void rankingUsesAdjustmentsAndCompetitionRanksForTies() {
  var result=YouthService.rank(List.of(new Ranking(1L,"10A1",0,100,-5,95),new Ranking(2L,"10A2",0,100,10,110),new Ranking(3L,"10A3",0,100,10,110),new Ranking(4L,"10A4",0,100,-20,80)));
  assertEquals(List.of(1,1,3,4),result.stream().map(Ranking::rank).toList()); assertEquals(110,result.getFirst().total()); assertEquals("10A2",result.getFirst().className());
 }
 @Test void activityCannotSkipSecretaryOrReturnFromApprovedToDraft() {
  assertNull(YouthService.activityNext("SUBMITTED","APPROVE")); assertEquals("SECRETARY_APPROVED",YouthService.activityNext("SUBMITTED","SECRETARY_APPROVE")); assertEquals("APPROVED",YouthService.activityNext("SECRETARY_APPROVED","APPROVE")); assertNull(YouthService.activityNext("APPROVED","SUBMIT"));
 }
 @Test void honorCannotPublishUntilIndependentApproval() {
  assertNull(YouthService.honorNext("DRAFT","PUBLISH")); assertNull(YouthService.honorNext("SUBMITTED","PUBLISH")); assertEquals("APPROVED",YouthService.honorNext("SUBMITTED","APPROVE")); assertEquals("PUBLISHED",YouthService.honorNext("APPROVED","PUBLISH")); assertEquals("WITHDRAWN",YouthService.honorNext("PUBLISHED","WITHDRAW"));
 }
 @Test void authorCannotApproveOwnHonorEvenWithPrincipalRole() {
  var h=HonorPeriod.builder().id(1L).authorId(10L).status("SUBMITTED").build(); when(honors.findForUpdate(1L)).thenReturn(Optional.of(h)); when(access.global(actor,"principal")).thenReturn(true);
  assertThrows(AppException.class,() -> service.reviewHonor(1L,new HonorReview(0,"APPROVE","Tự duyệt"),actor)); assertEquals("SUBMITTED",h.getStatus()); verifyNoInteractions(outbox);
 }
 @Test void batchValidationOccursBeforeAnyAttendanceMutation() {
  var a=YouthActivity.builder().id(1L).status("APPROVED").version(2).build(); var first=ActivityAttendance.builder().memberId(101L).branchId(8L).status("ABSENT").version(3).build(); var second=ActivityAttendance.builder().memberId(102L).branchId(8L).status("ABSENT").version(4).build();
  when(activities.findForUpdate(1L)).thenReturn(Optional.of(a)); when(attendance.findByActivityId(1L)).thenReturn(List.of(first,second)); when(branches.findById(8L)).thenReturn(Optional.of(YouthBranch.builder().id(8L).classId(80L).build())); when(access.global(actor,"admin","principal","doan_truong")).thenReturn(true);
  assertThrows(AppException.class,() -> service.saveAttendance(1L,new AttendanceBatch(2,List.of(new AttendanceInput(101L,"PRESENT",null,3),new AttendanceInput(102L,"PRESENT",null,0))),actor)); assertEquals("ABSENT",first.getStatus()); verify(attendance,never()).flush();
 }
 @Test void weekAlwaysNormalizesToMonday() { assertEquals(LocalDate.of(2026,10,26),YouthService.monday(LocalDate.of(2026,11,1))); }
 @Test void sameEmulationRequestReturnsOriginalLogWithoutAddingPointsAgain() {
  var request=UUID.randomUUID(); var week=LocalDate.of(2026,11,9); var old=EmulationLog.builder().id(5L).classId(80L).weekStart(week).points(5).reason("Phong trào").actorId(10L).requestId(request).build();
  when(access.global(actor,"doan_truong","giam_thi","principal")).thenReturn(true); when(users.findForUpdate(10L)).thenReturn(Optional.of(User.builder().id(10L).build())); when(logs.findByActorIdAndRequestId(10L,request)).thenReturn(Optional.of(old));
  assertSame(old,service.addPoints(new EmulationInput(80L,week,5," Phong trào ",request),actor)); verify(logs,never()).saveAndFlush(any()); verifyNoInteractions(outbox);
 }
 @Test void reusingEmulationRequestWithChangedPointsReturnsConflict() {
  var request=UUID.randomUUID(); var week=LocalDate.of(2026,11,9); var old=EmulationLog.builder().classId(80L).weekStart(week).points(5).reason("Phong trào").actorId(10L).requestId(request).build();
  when(access.global(actor,"doan_truong","giam_thi","principal")).thenReturn(true); when(users.findForUpdate(10L)).thenReturn(Optional.of(User.builder().id(10L).build())); when(logs.findByActorIdAndRequestId(10L,request)).thenReturn(Optional.of(old));
  var error=assertThrows(AppException.class,() -> service.addPoints(new EmulationInput(80L,week,-5,"Phong trào",request),actor)); assertEquals(409,error.getStatus().value()); verify(logs,never()).saveAndFlush(any()); verifyNoInteractions(outbox);
 }
 @Test void newEmulationRequestPersistsItsIdAndEmitsOneEvent() {
  var request=UUID.randomUUID(); var week=LocalDate.of(2026,11,9); var year=AcademicYear.builder().startDate(LocalDate.of(2026,9,1)).endDate(LocalDate.of(2027,5,31)).build();
  when(access.global(actor,"doan_truong","giam_thi","principal")).thenReturn(true); when(users.findForUpdate(10L)).thenReturn(Optional.of(User.builder().id(10L).build())); when(classes.findById(80L)).thenReturn(Optional.of(ClassEntity.builder().id(80L).academicYear(year).build()));
  when(logs.saveAndFlush(any(EmulationLog.class))).thenAnswer(call -> { EmulationLog log=call.getArgument(0); log.setId(5L); return log; });
  var saved=service.addPoints(new EmulationInput(80L,week,5," Phong trào ",request),actor); assertEquals(request,saved.getRequestId()); assertEquals("Phong trào",saved.getReason()); verify(outbox).publishEvent("YOUTH_EMULATION_ADJUSTED","YOUTH_EMULATION","5","{}");
 }
 @Test void transferredStudentCanBeMarkedInactiveInOriginalBranch() {
  var year=AcademicYear.builder().id(1L).build(); var b=YouthBranch.builder().id(8L).classId(80L).build(); var student=Student.builder().id(20L).studentCode("HS20").user(User.builder().fullName("Học sinh").build()).build();
  var m=YouthMember.builder().id(3L).studentId(20L).branchId(8L).status("ACTIVE").build(); when(access.global(actor,"admin","principal","doan_truong")).thenReturn(true);
  when(branches.findById(8L)).thenReturn(Optional.of(b)); when(classes.findById(80L)).thenReturn(Optional.of(ClassEntity.builder().id(80L).name("10A1").academicYear(year).build())); when(students.findById(20L)).thenReturn(Optional.of(student)); when(members.findById(3L)).thenReturn(Optional.of(m));
  assertEquals("TRANSFERRED",service.saveMember(3L,new MemberInput(20L,8L,"DV-20",LocalDate.of(2026,1,1),"TRANSFERRED",0),actor).status()); verifyNoInteractions(enrollments);
 }
}
