package vn.edu.thptphanvanhon.backend;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.*;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;
import vn.edu.thptphanvanhon.backend.modules.learning.service.*;
import vn.edu.thptphanvanhon.backend.modules.learning.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.*;
import vn.edu.thptphanvanhon.backend.modules.learning.dto.LearningDtos.*;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

/** Pending real PostgreSQL gate; never counts mocked repositories as concurrency acceptance. */
@EnabledIfSystemProperty(named="liveIntegration",matches="true") @SpringBootTest
class LearningQuizIntegrationTest extends AbstractIntegrationTest {
 @Autowired QuizService quiz; @Autowired GameResponseRepository responses; @Autowired GameRoomRepository rooms;
 @Autowired UserRepository users; @Autowired StudentRepository students; @Autowired AcademicYearRepository years; @Autowired TermRepository terms; @Autowired ClassEntityRepository classes; @Autowired EnrollmentRepository enrollments; @Autowired QuestionRepository questions;
 @Autowired PlatformTransactionManager tx;
 record Fixture(UserPrincipal host,Long classId,Long termId,Long questionId,List<UserPrincipal> pupils) {}
 User account(String prefix) { return users.saveAndFlush(User.builder().username(prefix).email(prefix+"@example.invalid").passwordHash("test-fixture-disabled-password").fullName(prefix).build()); }
 Fixture fixture() {
  return new TransactionTemplate(tx).execute(status -> {
   String suffix=UUID.randomUUID().toString().substring(0,8); var host=account("host"+suffix);
   var y=years.save(AcademicYear.builder().name("Quiz-"+suffix).startDate(LocalDate.now().minusMonths(1)).endDate(LocalDate.now().plusMonths(8)).build());
   var t=terms.save(Term.builder().academicYear(y).name("HK1").termNumber(1).startDate(y.getStartDate()).endDate(y.getEndDate()).build());
   var c=classes.save(ClassEntity.builder().academicYear(y).name("10Q"+suffix).gradeLevel(10).build());
   List<UserPrincipal> pupils=new ArrayList<>();
   for(int i=0;i<40;i++) { var u=account("s"+suffix+i); var s=students.save(Student.builder().user(u).studentCode("Q"+suffix+i).dateOfBirth(LocalDate.of(2009,1,1)).gender("NAM").enrollmentYear(2026).build()); enrollments.save(Enrollment.builder().student(s).academicYear(y).classEntity(c).status("STUDYING").build()); pupils.add(UserPrincipal.builder().id(u.getId()).grants(List.of(new GrantDto("student","GLOBAL","*"))).build()); }
   var question=questions.save(Question.builder().authorId(host.getId()).subjectId("TOAN").question("1+1?").options(List.of("1","2")).correctIndex(1).explanation("Cộng hai số một").build());
   return new Fixture(UserPrincipal.builder().id(host.getId()).grants(List.of(new GrantDto("principal","GLOBAL","*"))).build(),c.getId(),t.getId(),question.getId(),pupils);
  });
 }
 @Test @Timeout(120) void fortyStudentsJoinAndAnswerOnceWithoutLostResponses() throws Exception {
  var f=fixture(); var created=quiz.create(new RoomInput(f.classId(),f.termId(),"TOAN",List.of(f.questionId()),300),f.host());
  var pool=Executors.newFixedThreadPool(8);
  try {
   List<Future<?>> jobs=new ArrayList<>(); for(var pupil:f.pupils()) jobs.add(pool.submit(() -> quiz.join(created.pin(),pupil))); for(var j:jobs) j.get(60,TimeUnit.SECONDS);
   var lobby=quiz.read(created.id(),f.host()); assertEquals(40,lobby.participantCount()); var active=quiz.advance(lobby.id(),lobby.version(),false,f.host());
   jobs.clear(); for(var pupil:f.pupils()) jobs.add(pool.submit(() -> { var payload=quiz.answer(active.id(),new AnswerInput(0,1),pupil); assertTrue(payload.answered()); assertTrue(payload.results().isEmpty()); })); for(var j:jobs) j.get(60,TimeUnit.SECONDS);
   assertEquals(40,responses.findByRoomId(active.id()).size());
   assertEquals(409,assertThrows(AppException.class,() -> quiz.answer(active.id(),new AnswerInput(0,0),f.pupils().getFirst())).getStatus().value());
   var latest=quiz.read(active.id(),f.host()); var result=quiz.advance(latest.id(),latest.version(),false,f.host()); assertEquals("FINISHED",result.status()); assertEquals(40,result.leaders().size()); assertTrue(result.leaders().stream().allMatch(l -> l.correct()==1));
  } finally { pool.shutdownNow(); }
 }
}
