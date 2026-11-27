package vn.edu.thptphanvanhon.backend.modules.learning.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.*;
import vn.edu.thptphanvanhon.backend.modules.learning.dto.LearningDtos.*;
import java.time.*;
import java.security.SecureRandom;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class QuizService {
 private final GameRoomRepository rooms; private final GameQuestionRepository questions; private final QuestionRepository bank; private final GameResponseRepository responses;
 private final EnrollmentRepository enrollments; private final ClassEntityRepository classes; private final StudentRepository students;
 private final AcademicAccess access; private final LearningService learning; private final AuditService audit;
 private static final SecureRandom RANDOM=new SecureRandom();
 public static String pin() { String alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; StringBuilder b=new StringBuilder("PVH-"); for(int i=0;i<8;i++) b.append(alphabet.charAt(RANDOM.nextInt(alphabet.length()))); return b.toString(); }
 private static void denied() { throw new AppException(HttpStatus.FORBIDDEN,"QUIZ_FORBIDDEN","Bạn không thuộc phòng Quiz này"); }
 private boolean host(GameRoom r,UserPrincipal p) { return r.getHostId().equals(p.getId())&&(access.schoolReader(p)||access.teaches(p,r.getClassId(),r.getSubjectId(),r.getTermId())); }
 private boolean student(GameRoom r,UserPrincipal p) { var c=required(classes.findById(r.getClassId())); return access.role(p,"student")&&enrollments.findByStudentIdAndAcademicYearId(p.getId(),c.getAcademicYear().getId()).filter(e -> "STUDYING".equals(e.getStatus())&&e.getClassEntity().getId().equals(c.getId())).isPresent(); }
 private void member(GameRoom r,UserPrincipal p) { if(!host(r,p)&&!(r.getParticipants().contains(p.getId())&&student(r,p))) denied(); }
 private List<Leader> leaders(GameRoom r) {
  var values=responses.findByRoomId(r.getId()); return r.getParticipants().stream().map(id -> { var st=required(students.findById(id)); var answers=values.stream().filter(v -> v.getStudentId().equals(id)).toList(); return new Leader(id,st.getUser().getFullName(),answers.stream().filter(GameResponse::isCorrect).count(),answers.size()); }).sorted(Comparator.comparingLong(Leader::correct).reversed().thenComparing(Leader::studentId)).toList();
 }
 private RoomDto dto(GameRoom r,UserPrincipal p) {
  boolean host=host(r,p); var all=questions.findByRoomIdOrderByPositionAsc(r.getId());
  var current="QUESTION".equals(r.getStatus())?all.stream().filter(q -> q.getPosition()==r.getCurrentIndex()).findFirst():Optional.<GameQuestion>empty();
  return new RoomDto(r.getId(),r.getPin(),r.getStatus(),host,r.getCurrentIndex(),all.size(),r.getParticipants().size(),r.getClosesAt(),current.map(q -> new QuestionView(q.getPosition(),q.getQuestion(),q.getOptions())).orElse(null),r.getCurrentIndex()>=0&&responses.existsByRoomIdAndStudentIdAndQuestionIndex(r.getId(),p.getId(),r.getCurrentIndex()),host||"FINISHED".equals(r.getStatus())?leaders(r):List.of(),"FINISHED".equals(r.getStatus())?all.stream().map(q -> new Result(q.getPosition(),q.getCorrectIndex(),q.getExplanation())).toList():List.of(),r.getVersion());
 }
 @Transactional public RoomDto create(RoomInput input,UserPrincipal p) {
  learning.teach(input.classId(),input.termId(),input.subjectId(),p); if(new HashSet<>(input.questionIds()).size()!=input.questionIds().size()) throw invalid("Danh sách câu hỏi bị trùng");
  var selected=input.questionIds().stream().map(id -> required(bank.findById(id))).toList();
  if(selected.stream().anyMatch(q -> !q.getSubjectId().equals(input.subjectId())||(!access.schoolReader(p)&&!q.getAuthorId().equals(p.getId())))) denied();
  var r=rooms.saveAndFlush(GameRoom.builder().pin(pin()).hostId(p.getId()).classId(input.classId()).termId(input.termId()).subjectId(input.subjectId()).secondsPerQuestion(input.secondsPerQuestion()).build());
  for(int i=0;i<selected.size();i++) { var q=selected.get(i); questions.save(GameQuestion.builder().roomId(r.getId()).position(i).question(q.getQuestion()).options(List.copyOf(q.getOptions())).correctIndex(q.getCorrectIndex()).explanation(q.getExplanation()).build()); }
  audit.record(p.getId().toString(),"TEACHER","QUIZ_CREATED","GAME_ROOM",r.getId().toString(),null,null,null,"SUCCESS"); return dto(r,p);
 }
 public RoomDto read(Long id,UserPrincipal p) { var r=required(rooms.findById(id)); member(r,p); return dto(r,p); }
 public Page<RoomDto> mine(int page,UserPrincipal p) {
  if(page<1) throw invalid("Phân trang không hợp lệ");
  return rooms.findAll((Specification<GameRoom>)(root,q,cb) -> cb.equal(root.get("hostId"),p.getId()),PageRequest.of(page-1,20,Sort.by(Sort.Direction.DESC,"id"))).map(r -> { member(r,p); return dto(r,p); });
 }
 @Transactional public RoomDto join(String pin,UserPrincipal p) {
  var r=rooms.findByPin(pin).orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND,"QUIZ_NOT_FOUND","Không tìm thấy phòng"));
  if(!student(r,p)) denied();
  if(r.getParticipants().contains(p.getId())) return dto(r,p);
  if(!"WAITING".equals(r.getStatus())||r.getCreatedAt().isBefore(Instant.now().minus(Duration.ofDays(1)))) throw invalid("Phòng đã bắt đầu hoặc hết thời gian tham gia");
  if(r.getParticipants().size()>=100) throw invalid("Phòng đã đủ người tham gia");
  r.getParticipants().add(p.getId()); rooms.saveAndFlush(r); return dto(r,p);
 }
 @Transactional public RoomDto advance(Long id,long expected,boolean cancel,UserPrincipal p) {
  var r=required(rooms.findForUpdate(id)); if(!host(r,p)) denied(); version(expected,r.getVersion());
  if(Set.of("FINISHED","CANCELLED").contains(r.getStatus())) throw invalid("Phòng đã kết thúc");
  if(cancel) { r.setStatus("CANCELLED"); r.setClosesAt(null); }
  else {
   if(r.getParticipants().isEmpty()) throw invalid("Chưa có học sinh tham gia");
   int next=r.getCurrentIndex()+1; int count=questions.findByRoomIdOrderByPositionAsc(id).size();
   if(next>=count) { r.setStatus("FINISHED"); r.setClosesAt(null); }
   else { r.setCurrentIndex(next); r.setStatus("QUESTION"); r.setClosesAt(Instant.now().plusSeconds(r.getSecondsPerQuestion())); }
  }
  rooms.saveAndFlush(r); audit.record(p.getId().toString(),"TEACHER",cancel?"QUIZ_CANCELLED":"QUIZ_ADVANCED","GAME_ROOM",id.toString(),null,null,null,"SUCCESS"); return dto(r,p);
 }
 public static void answerWindow(GameRoom r,int index,Instant now) { if(!"QUESTION".equals(r.getStatus())||r.getCurrentIndex()!=index||r.getClosesAt()==null||!now.isBefore(r.getClosesAt())) throw invalid("Câu hỏi đã đóng hoặc đã chuyển sang câu khác"); }
 @Transactional public RoomDto answer(Long id,AnswerInput input,UserPrincipal p) {
  var r=required(rooms.findForUpdate(id)); if(!r.getParticipants().contains(p.getId())||!student(r,p)) denied(); answerWindow(r,input.questionIndex(),Instant.now());
  var q=required(questions.findByRoomIdAndPosition(id,input.questionIndex())); if(input.answerIndex()>=q.getOptions().size()) throw invalid("Lựa chọn không tồn tại");
  if(responses.existsByRoomIdAndStudentIdAndQuestionIndex(id,p.getId(),input.questionIndex())) throw new AppException(HttpStatus.CONFLICT,"ANSWER_ALREADY_SENT","Đáp án đã được ghi nhận; không được nộp lại");
  responses.saveAndFlush(GameResponse.builder().roomId(id).studentId(p.getId()).questionIndex(input.questionIndex()).answerIndex(input.answerIndex()).correct(q.getCorrectIndex()==input.answerIndex()).build()); return dto(r,p);
 }
}
