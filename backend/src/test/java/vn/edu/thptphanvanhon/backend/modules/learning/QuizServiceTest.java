package vn.edu.thptphanvanhon.backend.modules.learning;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.edu.thptphanvanhon.backend.modules.learning.service.*;
import vn.edu.thptphanvanhon.backend.modules.learning.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.*;
import vn.edu.thptphanvanhon.backend.modules.learning.dto.LearningDtos.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import tools.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
@ExtendWith(MockitoExtension.class)
class QuizServiceTest {
 @Mock GameRoomRepository rooms; @Mock GameQuestionRepository questions; @Mock QuestionRepository bank; @Mock GameResponseRepository responses;
 @Mock EnrollmentRepository enrollments; @Mock ClassEntityRepository classes; @Mock StudentRepository students; @Mock AcademicAccess access; @Mock LearningService learning; @Mock AuditService audit;
 @InjectMocks QuizService service;
 final UserPrincipal host=UserPrincipal.builder().id(10L).build();
 GameRoom room() { return GameRoom.builder().id(1L).pin("PVH-ABCDEFGH").hostId(10L).classId(2L).termId(3L).subjectId("TOAN").status("QUESTION").currentIndex(0).closesAt(Instant.now().plusSeconds(60)).build(); }
 @Test void currentQuestionPayloadNeverLeaksAnswerOrExplanationBeforeFinish() {
  var r=room(); when(rooms.findById(1L)).thenReturn(Optional.of(r)); when(access.schoolReader(host)).thenReturn(true);
  when(questions.findByRoomIdOrderByPositionAsc(1L)).thenReturn(List.of(GameQuestion.builder().position(0).question("2+2?").options(List.of("3","4")).correctIndex(1).explanation("SECRET ANSWER EXPLANATION").build()));
  var json=new ObjectMapper().writeValueAsString(service.read(1L,host)); assertFalse(json.contains("correctIndex")); assertFalse(json.contains("SECRET ANSWER EXPLANATION")); assertTrue(json.contains("2+2?"));
 }
 @Test void staleOrExpiredQuestionRejectsAnswer() {
  var r=room(); Instant end=r.getClosesAt(); QuizService.answerWindow(r,0,end.minusNanos(1));
  assertThrows(AppException.class,() -> QuizService.answerWindow(r,1,Instant.now())); assertThrows(AppException.class,() -> QuizService.answerWindow(r,0,end)); r.setStatus("FINISHED"); assertThrows(AppException.class,() -> QuizService.answerWindow(r,0,Instant.now()));
 }
 @Test void unrelatedUserCannotPollRoom() {
  when(rooms.findById(1L)).thenReturn(Optional.of(room())); assertThrows(AppException.class,() -> service.read(1L,UserPrincipal.builder().id(999L).build())); verifyNoInteractions(questions,responses);
 }
 @Test void pinHasEightRandomNonAmbiguousCharacters() {
  Set<String> pins=new HashSet<>(); for(int i=0;i<1000;i++) { var pin=QuizService.pin(); assertTrue(pin.matches("PVH-[A-HJ-NP-Z2-9]{8}")); pins.add(pin); } assertEquals(1000,pins.size());
 }
}
