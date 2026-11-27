package vn.edu.thptphanvanhon.backend.modules.learning;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.thptphanvanhon.backend.modules.learning.service.LearningService;
import vn.edu.thptphanvanhon.backend.modules.learning.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.*;
import vn.edu.thptphanvanhon.backend.modules.learning.dto.LearningDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Student;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.time.Instant;
import java.math.BigDecimal;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
@ExtendWith(MockitoExtension.class)
class LearningServiceTest {
 @Mock ClassAssignmentRepository assignments; @Mock SubmissionRepository submissions; @Mock CommentRepository comments; @Mock QuestionRepository questions;
 @Mock ClassEntityRepository classes; @Mock TermRepository terms; @Mock SubjectRepository subjects; @Mock EnrollmentRepository enrollments; @Mock StudentRepository students; @Mock TeachingAssignmentRepository teaching; @Mock StoredFileRepository files;
 @Mock AcademicAccess access; @Mock AuditService audit; @Mock OutboxService outbox; @InjectMocks LearningService service;
 final UserPrincipal actor=UserPrincipal.builder().id(10L).build();
 ClassAssignment assignment() { return ClassAssignment.builder().id(1L).classId(2L).termId(3L).subjectId("TOAN").teacherId(20L).title("Bài 1").instructions("Làm bài").dueAt(Instant.now().plusSeconds(600)).students(Set.of(10L)).build(); }
 @Test void deadlineIsServerEnforcedAtExactBoundary() {
  Instant end=Instant.parse("2026-11-01T00:00:00Z"); LearningService.submissionWindow(false,end,end.minusNanos(1));
  assertThrows(AppException.class,() -> LearningService.submissionWindow(false,end,end)); assertThrows(AppException.class,() -> LearningService.submissionWindow(true,end,end.minusSeconds(10)));
 }
 @Test void studentOutsideAssignmentCannotSubmit() {
  var a=assignment(); a.setStudents(Set.of(99L)); when(assignments.findForUpdate(1L)).thenReturn(Optional.of(a)); when(access.role(actor,"student")).thenReturn(true);
  assertThrows(AppException.class,() -> service.submit(1L,new SubmissionInput("Bài làm",null,0),actor)); verifyNoInteractions(submissions);
 }
 @Test void gradedSubmissionCannotBeReplacedEvenBeforeDeadline() {
  var a=assignment(); when(assignments.findForUpdate(1L)).thenReturn(Optional.of(a)); when(access.role(actor,"student")).thenReturn(true);
  var s=StudentSubmission.builder().id(5L).assignmentId(1L).studentId(10L).answer("Bản đã chấm").gradedAt(Instant.now()).build(); when(submissions.findByAssignmentIdAndStudentId(1L,10L)).thenReturn(Optional.of(s));
  assertThrows(AppException.class,() -> service.submit(1L,new SubmissionInput("Bản mới",null,0),actor)); assertEquals("Bản đã chấm",s.getAnswer()); verify(submissions,never()).saveAndFlush(any());
 }
 @Test void gradingEmitsRecipientEventWithSavedFeedback() {
  var a=assignment(); var s=StudentSubmission.builder().id(5L).assignmentId(1L).studentId(100L).answer("Bài làm").build();
  when(submissions.findById(5L)).thenReturn(Optional.of(s)); when(assignments.findForUpdate(1L)).thenReturn(Optional.of(a)); when(access.schoolReader(actor)).thenReturn(true);
  when(students.findById(100L)).thenReturn(Optional.of(Student.builder().id(100L).studentCode("HS100").user(User.builder().fullName("An").build()).build()));
  var result=service.grade(5L,new GradeInput(new BigDecimal("8.5"),"Làm tốt",0),actor);
  assertEquals(new BigDecimal("8.5"),result.grade()); assertEquals("Làm tốt",result.feedback()); assertNotNull(result.gradedAt()); verify(outbox).publishEvent("SUBMISSION_GRADED","SUBMISSION","5","{\"recipientId\":100}");
 }
 @Test void unrelatedUserCannotDownloadStudentSubmission() {
  var file=UUID.randomUUID(); var s=StudentSubmission.builder().assignmentId(1L).studentId(100L).fileId(file).build();
  when(submissions.findByFileId(file)).thenReturn(List.of(s)); when(assignments.findById(1L)).thenReturn(Optional.of(assignment())); when(access.personalStudents(actor)).thenReturn(Set.of());
  assertFalse(service.canDownload(file,actor));
 }
 @Test void assignmentRosterKeepsOriginalRecipientsIncludingNonSubmitters() {
  var a=assignment(); a.setStudents(Set.of(10L,11L)); when(assignments.findById(1L)).thenReturn(Optional.of(a)); when(access.schoolReader(actor)).thenReturn(true);
  var s=StudentSubmission.builder().id(5L).assignmentId(1L).studentId(10L).answer("Bài làm").build(); when(submissions.findByAssignmentId(1L)).thenReturn(List.of(s));
  var first=Student.builder().id(10L).studentCode("HS010").user(User.builder().fullName("An").build()).build(); var second=Student.builder().id(11L).studentCode("HS011").user(User.builder().fullName("Bình").build()).build();
  when(students.findById(10L)).thenReturn(Optional.of(first)); when(students.findAllById(a.getStudents())).thenReturn(List.of(second,first));
  var result=service.assignmentRoster(1L,actor);
  assertEquals(List.of(10L,11L),result.stream().map(AssignmentStudentDto::studentId).toList()); assertEquals(5L,result.getFirst().submission().id()); assertNull(result.getLast().submission()); verifyNoInteractions(enrollments);
 }
 @Test void personalReaderCannotReadClassSubmissionRoster() {
  when(assignments.findById(1L)).thenReturn(Optional.of(assignment()));
  assertThrows(AppException.class,() -> service.assignmentRoster(1L,actor)); verifyNoInteractions(submissions,students);
 }
}
