package vn.edu.thptphanvanhon.backend.modules.learning.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import jakarta.persistence.criteria.Predicate;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.storage.StoredFileRepository;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.*;
import vn.edu.thptphanvanhon.backend.modules.learning.dto.LearningDtos.*;
import vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService;
import java.time.*;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class LearningService {
 private final ClassAssignmentRepository assignments;
 private final SubmissionRepository submissions;
 private final CommentRepository comments;
 private final QuestionRepository questions;
 private final ClassEntityRepository classes;
 private final TermRepository terms;
 private final SubjectRepository subjects;
 private final EnrollmentRepository enrollments;
 private final StudentRepository students;
 private final TeachingAssignmentRepository teaching;
 private final StoredFileRepository files;
 private final AcademicAccess access;
 private final AuditService audit;
 private final OutboxService outbox;
 private static void denied() { throw new AppException(HttpStatus.FORBIDDEN,"LEARNING_FORBIDDEN","Không có quyền truy cập lớp học hoặc bài làm này"); }
 private PageRequest page(int page,int size) { if(page<1||size<1||size>100) throw invalid("Phân trang không hợp lệ"); return PageRequest.of(page-1,size,Sort.by(Sort.Direction.DESC,"id")); }
 public void teach(Long classId,Long termId,String subjectId,UserPrincipal p) {
  var c=required(classes.findById(classId)); var term=required(terms.findById(termId)); required(subjects.findById(subjectId));
  if(!c.getAcademicYear().getId().equals(term.getAcademicYear().getId())) throw invalid("Lớp và học kỳ khác năm học"); access.teachSubject(p,classId,subjectId,termId);
 }
 private void file(UUID id,UUID old,UserPrincipal p) { if(id==null||Objects.equals(id,old)) return; if(!p.getId().toString().equals(required(files.findById(id)).getUploadedBy())) denied(); }
 private boolean teacher(ClassAssignment a,UserPrincipal p) { return access.schoolReader(p)||access.teaches(p,a.getClassId(),a.getSubjectId(),a.getTermId()); }
 private boolean reader(ClassAssignment a,UserPrincipal p) { return teacher(a,p)||a.getStudents().stream().anyMatch(access.personalStudents(p)::contains); }
 private void event(UserPrincipal p,String action,String type,Long id,String payload) { audit.record(p.getId().toString(),"LEARNING",action,type,id.toString(),null,null,null,"SUCCESS"); outbox.publishEvent(action,type,id.toString(),payload); }
 private SubmissionDto submission(StudentSubmission s) { var st=required(students.findById(s.getStudentId())); return new SubmissionDto(s.getId(),s.getAssignmentId(),s.getStudentId(),st.getUser().getFullName(),st.getStudentCode(),s.getAnswer(),s.getFileId(),s.getSubmittedAt(),s.getGrade(),s.getFeedback(),s.getGradedAt(),s.getVersion()); }
 private AssignmentDto dto(ClassAssignment a,UserPrincipal p) {
  var mine=submissions.findByAssignmentIdAndStudentId(a.getId(),p.getId()); boolean staff=teacher(a,p); var submitted=staff?submissions.findByAssignmentId(a.getId()):List.<StudentSubmission>of();
  return new AssignmentDto(a.getId(),a.getClassId(),required(classes.findById(a.getClassId())).getName(),a.getTermId(),a.getSubjectId(),required(subjects.findById(a.getSubjectId())).getName(),a.getTitle(),a.getInstructions(),a.getDueAt(),a.getFileId(),a.isCancelled(),a.getTeacherId(),staff?a.getStudents().size():0,submitted.size(),(int)submitted.stream().filter(s -> s.getGradedAt()!=null).count(),mine.map(this::submission).orElse(null),a.getVersion());
 }
 public Page<AssignmentDto> list(Long classId,Long termId,String subjectId,String status,String deadline,int page,int size,UserPrincipal p) {
  if(status!=null&&!Set.of("PENDING","SUBMITTED","GRADED","CANCELLED").contains(status)) throw invalid("Trạng thái bài tập không hợp lệ");
  if(status!=null&&!"CANCELLED".equals(status)&&!access.role(p,"student")) throw invalid("Bộ lọc bài nộp cá nhân dành cho học sinh");
  if(deadline!=null&&!Set.of("OPEN","OVERDUE").contains(deadline)) throw invalid("Bộ lọc hạn nộp không hợp lệ");
  Instant now=Instant.now();
  Set<Long> personal=access.personalStudents(p); var actual=teaching.findByTeacherId(p.getId()).stream().filter(a -> access.teaches(p,a.getClassEntity().getId(),a.getSubject().getId(),a.getTerm()==null?null:a.getTerm().getId())).toList();
  Specification<ClassAssignment> spec=(root,q,cb) -> {
   var allowed=new ArrayList<Predicate>(); if(access.schoolReader(p)) allowed.add(cb.conjunction());
   if(!personal.isEmpty()) { q.distinct(true); allowed.add(root.join("students",jakarta.persistence.criteria.JoinType.LEFT).in(personal)); }
   for(var t:actual) allowed.add(cb.and(cb.equal(root.get("classId"),t.getClassEntity().getId()),cb.equal(root.get("subjectId"),t.getSubject().getId()),t.getTerm()==null?cb.conjunction():cb.equal(root.get("termId"),t.getTerm().getId())));
   Predicate state=cb.conjunction();
   if(status!=null) {
    if("CANCELLED".equals(status)) state=cb.isTrue(root.get("cancelled"));
    else {
     var submitted=q.subquery(Long.class); var s=submitted.from(StudentSubmission.class);
     var match=new ArrayList<Predicate>(); match.add(cb.equal(s.get("assignmentId"),root.get("id"))); match.add(cb.equal(s.get("studentId"),p.getId()));
     if("SUBMITTED".equals(status)) match.add(cb.isNull(s.get("gradedAt")));
     if("GRADED".equals(status)) match.add(cb.isNotNull(s.get("gradedAt")));
     submitted.select(s.get("assignmentId")).where(match.toArray(Predicate[]::new));
     state=cb.and(cb.isFalse(root.get("cancelled")),"PENDING".equals(status)?cb.not(cb.exists(submitted)):cb.exists(submitted));
    }
   }
   Predicate due=deadline==null?cb.conjunction():cb.and(cb.isFalse(root.get("cancelled")),"OPEN".equals(deadline)?cb.greaterThan(root.get("dueAt"),now):cb.lessThanOrEqualTo(root.get("dueAt"),now));
   return cb.and(cb.or(allowed.toArray(Predicate[]::new)),classId==null?cb.conjunction():cb.equal(root.get("classId"),classId),termId==null?cb.conjunction():cb.equal(root.get("termId"),termId),subjectId==null?cb.conjunction():cb.equal(root.get("subjectId"),subjectId),state,due);
  };
  return assignments.findAll(spec,page(page,size)).map(a -> dto(a,p));
 }
 @Transactional public AssignmentDto create(AssignmentInput r,UserPrincipal p) {
  teach(r.classId(),r.termId(),r.subjectId(),p); if(!r.dueAt().isAfter(Instant.now())) throw invalid("Hạn nộp phải ở tương lai"); file(r.fileId(),null,p);
  var ids=enrollments.findByClassEntityId(r.classId()).stream().filter(e -> "STUDYING".equals(e.getStatus())).map(e -> e.getStudent().getId()).toList(); if(ids.isEmpty()) throw invalid("Lớp chưa có học sinh đang học");
  var a=assignments.saveAndFlush(ClassAssignment.builder().classId(r.classId()).termId(r.termId()).subjectId(r.subjectId()).teacherId(p.getId()).title(r.title().trim()).instructions(r.instructions()).dueAt(r.dueAt()).fileId(r.fileId()).students(new HashSet<>(ids)).build());
  event(p,"ASSIGNMENT_CREATED","ASSIGNMENT",a.getId(),"{\"classId\":"+r.classId()+"}"); return dto(a,p);
 }
 public AssignmentDto read(Long id,UserPrincipal p) { var a=required(assignments.findById(id)); if(!reader(a,p)) denied(); return dto(a,p); }
 @Transactional public AssignmentDto cancel(Long id,long expected,UserPrincipal p) { var a=required(assignments.findForUpdate(id)); if(!teacher(a,p)) denied(); version(expected,a.getVersion()); a.setCancelled(true); assignments.saveAndFlush(a); event(p,"ASSIGNMENT_CANCELLED","ASSIGNMENT",id,"{}"); return dto(a,p); }
 public static void submissionWindow(boolean cancelled,Instant dueAt,Instant now) { if(cancelled||!now.isBefore(dueAt)) throw invalid("Bài tập đã hủy hoặc đã hết hạn nộp"); }
 @Transactional public SubmissionDto submit(Long id,SubmissionInput r,UserPrincipal p) {
  var a=required(assignments.findForUpdate(id)); if(!access.role(p,"student")||!a.getStudents().contains(p.getId())) denied(); submissionWindow(a.isCancelled(),a.getDueAt(),Instant.now());
  if((r.answer()==null||r.answer().isBlank())&&r.fileId()==null) throw invalid("Cần nội dung hoặc tệp bài làm");
  var s=submissions.findByAssignmentIdAndStudentId(id,p.getId()).orElseGet(() -> StudentSubmission.builder().assignmentId(id).studentId(p.getId()).build()); version(r.version(),s.getVersion());
  if(s.getGradedAt()!=null) throw invalid("Bài đã chấm không được thay thế"); file(r.fileId(),s.getFileId(),p); s.setAnswer(r.answer()==null?"":r.answer()); s.setFileId(r.fileId()); s.setSubmittedAt(Instant.now()); submissions.saveAndFlush(s); event(p,"ASSIGNMENT_SUBMITTED","SUBMISSION",s.getId(),"{\"assignmentId\":"+id+"}"); return submission(s);
 }
 public List<SubmissionDto> submissions(Long id,UserPrincipal p) { var a=required(assignments.findById(id)); if(teacher(a,p)) return submissions.findByAssignmentId(id).stream().map(this::submission).toList(); var ids=access.personalStudents(p); if(a.getStudents().stream().noneMatch(ids::contains)) denied(); return submissions.findByAssignmentId(id).stream().filter(s -> ids.contains(s.getStudentId())).map(this::submission).toList(); }
 public List<AssignmentStudentDto> assignmentRoster(Long id,UserPrincipal p) {
  var a=required(assignments.findById(id)); if(!teacher(a,p)) denied();
  var byStudent=new HashMap<Long,SubmissionDto>(); submissions.findByAssignmentId(id).forEach(s -> byStudent.put(s.getStudentId(),submission(s)));
  return students.findAllById(a.getStudents()).stream().map(s -> new AssignmentStudentDto(s.getId(),s.getUser().getFullName(),s.getStudentCode(),byStudent.get(s.getId()))).sorted(Comparator.comparing(AssignmentStudentDto::studentCode)).toList();
 }
 @Transactional public SubmissionDto grade(Long id,GradeInput r,UserPrincipal p) {
  var initial=required(submissions.findById(id)); var a=required(assignments.findForUpdate(initial.getAssignmentId())); if(!teacher(a,p)) denied(); var s=required(submissions.findById(id)); version(r.version(),s.getVersion()); GradeService.validScore(r.grade());
  s.setGrade(r.grade()); s.setFeedback(r.feedback().trim()); s.setGraderId(p.getId()); s.setGradedAt(Instant.now()); submissions.saveAndFlush(s);
  event(p,"SUBMISSION_GRADED","SUBMISSION",id,"{\"recipientId\":"+s.getStudentId()+"}"); return submission(s);
 }
 public boolean canDownload(UUID id,UserPrincipal p) {
  if(assignments.findByFileId(id).stream().anyMatch(a -> reader(a,p))) return true;
  return submissions.findByFileId(id).stream().anyMatch(s -> access.personalStudents(p).contains(s.getStudentId())||assignments.findById(s.getAssignmentId()).filter(a -> teacher(a,p)).isPresent());
 }
 private void homeroom(Long classId,Long termId,Long studentId,UserPrincipal p) {
  var c=required(classes.findById(classId)); var t=required(terms.findById(termId)); if(!c.getAcademicYear().getId().equals(t.getAcademicYear().getId())) throw invalid("Lớp và học kỳ khác năm học");
  if(!access.schoolReader(p)&&!access.homeroom(p,classId)) denied();
  if(enrollments.findByStudentIdAndAcademicYearId(studentId,t.getAcademicYear().getId()).filter(e -> e.getClassEntity().getId().equals(classId)).isEmpty()) throw invalid("Học sinh không thuộc lớp này trong năm học");
 }
 private CommentDto comment(TeacherComment c) { return new CommentDto(c.getId(),c.getStudentId(),required(students.findById(c.getStudentId())).getUser().getFullName(),c.getClassId(),c.getTermId(),c.getAuthorId(),c.getCategory(),c.getContent(),c.isVisibleToStudent(),c.getUpdatedAt(),c.getVersion()); }
 public List<CommentDto> comments(Long studentId,Long termId,UserPrincipal p) {
  var t=required(terms.findById(termId)); access.readStudent(p,studentId,t.getAcademicYear().getId()); boolean personal=access.personalStudents(p).contains(studentId);
  return comments.findAll((Specification<TeacherComment>)(root,q,cb) -> cb.and(cb.equal(root.get("studentId"),studentId),cb.equal(root.get("termId"),termId),personal?cb.isTrue(root.get("visibleToStudent")):cb.conjunction())).stream().filter(c -> personal||access.schoolReader(p)||access.homeroom(p,c.getClassId())).map(this::comment).toList();
 }
 @Transactional public CommentDto saveComment(Long id,CommentInput r,UserPrincipal p) {
  homeroom(r.classId(),r.termId(),r.studentId(),p); var c=id==null?TeacherComment.builder().studentId(r.studentId()).classId(r.classId()).termId(r.termId()).authorId(p.getId()).build():required(comments.findById(id));
  if(id!=null) { if(!Objects.equals(c.getStudentId(),r.studentId())||!Objects.equals(c.getTermId(),r.termId())||!Objects.equals(c.getClassId(),r.classId())) throw invalid("Không chuyển nhận xét sang hồ sơ khác"); version(r.version(),c.getVersion()); }
  c.setCategory(r.category()); c.setContent(r.content()); c.setVisibleToStudent(r.visibleToStudent()); c.setUpdatedAt(Instant.now()); comments.saveAndFlush(c); event(p,"COMMENT_SAVED","TEACHER_COMMENT",c.getId(),"{}"); return comment(c);
 }
 public QuestionDto questionDto(Question q) { return new QuestionDto(q.getId(),q.getSubjectId(),q.getQuestion(),q.getOptions(),q.getCorrectIndex(),q.getExplanation(),q.getVersion()); }
 public Page<QuestionDto> questions(Long classId,Long termId,String subjectId,int page,int size,UserPrincipal p) { teach(classId,termId,subjectId,p); return questions.findAll((Specification<Question>)(root,q,cb) -> cb.and(cb.equal(root.get("subjectId"),subjectId),access.schoolReader(p)?cb.conjunction():cb.equal(root.get("authorId"),p.getId())),page(page,size)).map(this::questionDto); }
 @Transactional public QuestionDto saveQuestion(Long id,QuestionInput r,UserPrincipal p) {
  teach(r.classId(),r.termId(),r.subjectId(),p); if(r.correctIndex()>=r.options().size()) throw invalid("Đáp án đúng nằm ngoài danh sách lựa chọn"); if(new HashSet<>(r.options().stream().map(String::trim).toList()).size()!=r.options().size()) throw invalid("Các lựa chọn không được trùng nhau");
  var q=id==null?Question.builder().authorId(p.getId()).build():required(questions.findById(id)); if(id!=null) { if(!access.schoolReader(p)&&!q.getAuthorId().equals(p.getId())) denied(); version(r.version(),q.getVersion()); }
  q.setSubjectId(r.subjectId()); q.setQuestion(r.question()); q.setOptions(List.copyOf(r.options())); q.setCorrectIndex(r.correctIndex()); q.setExplanation(r.explanation()); questions.saveAndFlush(q); event(p,"QUESTION_SAVED","QUESTION",q.getId(),"{}"); return questionDto(q);
 }
 public List<RosterStudent> roster(Long classId,Long termId,String subjectId,UserPrincipal p) { teach(classId,termId,subjectId,p); return enrollments.findByClassEntityId(classId).stream().filter(e -> "STUDYING".equals(e.getStatus())).map(e -> new RosterStudent(e.getStudent().getId(),e.getStudent().getStudentCode(),e.getStudent().getUser().getFullName())).sorted(Comparator.comparing(RosterStudent::studentCode)).toList(); }
}
