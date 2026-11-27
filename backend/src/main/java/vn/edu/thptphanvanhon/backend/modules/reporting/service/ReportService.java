package vn.edu.thptphanvanhon.backend.modules.reporting.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.*;
import vn.edu.thptphanvanhon.backend.modules.academic.service.*;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.SchoolScheduleRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.notification.repository.MailDeliveryRepository;
import vn.edu.thptphanvanhon.backend.modules.notification.service.NotificationService;
import java.time.*;
import java.math.*;
import java.util.*;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class ReportService {
 private static final String QUALITY_CTE="with precomputed as (select r.student_id,r.subject_id,r.avg_score as mean from subject_term_results r join enrollments e on e.student_id=r.student_id join terms t on t.id=r.term_id and t.academic_year_id=e.academic_year_id join gradebooks g on g.class_id=e.class_id and g.term_id=r.term_id and g.subject_id=r.subject_id where r.term_id=:term and g.status='PUBLISHED' and r.avg_score is not null), legacy_means as (select s.student_id,a.subject_id,round(sum(s.value*(case coalesce(a.legacy_assessment_type,a.assessment_type) when 'FINAL' then 3 when 'TEST1' then 2 when 'MIDTERM' then 2 else 1 end))/sum(case coalesce(a.legacy_assessment_type,a.assessment_type) when 'FINAL' then 3 when 'TEST1' then 2 when 'MIDTERM' then 2 else 1 end),1) as mean from scores s join assessments a on a.id=s.assessment_id where a.term_id=:term and a.is_published and s.value is not null and s.attempt=1 and not exists(select 1 from precomputed p where p.student_id=s.student_id and p.subject_id=a.subject_id) group by s.student_id,a.subject_id), subject_means as (select * from precomputed union all select * from legacy_means), averages as (select student_id,round(avg(mean),1) as mean from subject_means group by student_id), quality as (select st.id,st.student_code,u.full_name,c.name as class_name,av.mean,case when av.mean is null then 'CHUA_CO_DIEM' when av.mean>=8 then 'TOT' when av.mean>=6.5 then 'KHA' when av.mean>=5 then 'DAT' else 'CAN_CO_GANG' end as band from students st join users u on u.id=st.id join enrollments e on e.student_id=st.id join classes c on c.id=e.class_id left join averages av on av.student_id=st.id where e.academic_year_id=:year and e.status='STUDYING' and (cast(:class as bigint) is null or c.id=:class) and (cast(:grade as integer) is null or c.grade_level=:grade)) ";
 private final NamedParameterJdbcTemplate jdbc; private final AcademicAccess access; private final AcademicYearRepository years; private final TermRepository terms;
 private final ClassEntityRepository classes; private final UserRepository users; private final SchoolScheduleRepository schedules;
 private final AuditLogRepository audit; private final MailDeliveryRepository mail; private final NotificationService notifications;
 private void school(UserPrincipal p) { access.manage(p); }
 private long count(String sql,Map<String,?> params) { return Optional.ofNullable(jdbc.queryForObject(sql,params,Long.class)).orElse(0L); }
 public record Dashboard(String scope,Map<String,Long> counts) {}
 public Dashboard dashboard(Long yearId,UserPrincipal p) {
  Long year=yearId==null?years.findByIsCurrentTrue().map(y -> y.getId()).orElse(null):required(years.findById(yearId)).getId(); Map<String,Long> values=new LinkedHashMap<>(); values.put("unreadNotifications",notifications.unread(p));
  if(access.schoolReader(p)&&year!=null) {
   var params=Map.of("year",year); values.put("classes",count("select count(*) from classes where academic_year_id=:year",params)); values.put("students",count("select count(*) from enrollments where academic_year_id=:year and status='STUDYING'",params));
   values.put("teachers",count("select count(distinct teacher_id) from teaching_assignments where academic_year_id=:year",params)); values.put("unpublishedAssessments",count("select count(*) from assessments a join terms t on t.id=a.term_id where t.academic_year_id=:year and not a.is_published",params)); values.put("pendingScoreChanges",count("select count(*) from score_change_requests r join scores s on s.id=r.score_id join assessments a on a.id=s.assessment_id join terms t on t.id=a.term_id where r.status='PENDING' and t.academic_year_id=:year",params)); return new Dashboard("SCHOOL",values);
  }
  var ids=access.personalStudents(p); if(!ids.isEmpty()) {
   values.put("linkedStudents",(long)ids.size()); Map<String,Object> params=new HashMap<>(); params.put("ids",ids); params.put("year",year);
   values.put("openAssignments",count("select count(distinct a.id) from class_assignments a join assignment_students s on s.assignment_id=a.id join classes c on c.id=a.class_id where s.student_id in (:ids) and not a.cancelled and a.due_at>now() and (cast(:year as bigint) is null or c.academic_year_id=:year)",params)); return new Dashboard("PERSONAL",values);
  }
  if(access.role(p,"teacher","gv_bomon","gv_chunhiem")) {
   Map<String,Object> params=new HashMap<>(); params.put("id",p.getId()); params.put("year",year);
   values.put("classesInScope",(long)access.readableClasses(p,year).size()); values.put("assignmentsCreated",count("select count(*) from class_assignments a join classes c on c.id=a.class_id where a.teacher_id=:id and not a.cancelled and (cast(:year as bigint) is null or c.academic_year_id=:year)",params)); values.put("ungradedSubmissions",count("select count(*) from student_submissions s join class_assignments a on a.id=s.assignment_id join classes c on c.id=a.class_id where a.teacher_id=:id and not a.cancelled and s.graded_at is null and (cast(:year as bigint) is null or c.academic_year_id=:year)",params)); return new Dashboard("TEACHER",values);
  }
  return new Dashboard("ACCOUNT",values);
 }
 public Map<String,Long> technical(UserPrincipal p) {
  if(!access.global(p,"admin")) throw new AppException(HttpStatus.FORBIDDEN,"TECHNICAL_FORBIDDEN","Cần vai trò quản trị kỹ thuật");
  Map<String,Long> result=new LinkedHashMap<>(); result.put("users",users.count()); result.put("disabledUsers",count("select count(*) from users where status='DISABLED'",Map.of())); result.put("departments",count("select count(*) from departments",Map.of())); result.put("storedFiles",count("select count(*) from stored_files",Map.of())); result.put("pendingOutbox",count("select count(*) from outbox_events where status='PENDING'",Map.of())); result.put("pendingMail",mail.countByStatus("PENDING")+mail.countByStatus("RETRY")); result.put("failedMail",mail.countByStatus("DEAD")); return result;
 }
 public record AttendanceReport(Map<String,Long> counts,long recorded,BigDecimal presentRate,String scope) {}
 public AttendanceReport attendance(Long yearId,Long classId,LocalDate from,LocalDate to,UserPrincipal p) {
  var year=required(years.findById(yearId)); LocalDate start=from==null?year.getStartDate():from; LocalDate end=to==null?year.getEndDate():to;
  if(start.isAfter(end)) throw invalid("Khoảng ngày không hợp lệ"); Set<Long> ids=access.global(p,"principal","giao_vu","giam_thi")?classes.findByAcademicYearId(yearId).stream().map(c -> c.getId()).collect(java.util.stream.Collectors.toSet()):access.readableClasses(p,yearId);
  if(classId!=null) { if(!ids.contains(classId)) throw new AppException(HttpStatus.FORBIDDEN,"REPORT_FORBIDDEN","Lớp nằm ngoài phạm vi báo cáo"); ids=Set.of(classId); }
  Map<String,Long> result=new LinkedHashMap<>(); if(!ids.isEmpty()) jdbc.query("select coalesce(r.status,'UNRECORDED') as status,count(*) as count from attendance_records r join attendance_sessions s on s.id=r.session_id where s.class_id in (:ids) and s.session_date between :start and :end group by r.status",Map.of("ids",ids,"start",start,"end",end),(org.springframework.jdbc.core.RowCallbackHandler) row -> result.put(row.getString("status"),row.getLong("count")));
  long recorded=result.entrySet().stream().filter(e -> !e.getKey().equals("UNRECORDED")).mapToLong(Map.Entry::getValue).sum(); long present=result.getOrDefault("PRESENT",0L)+result.getOrDefault("LATE",0L); BigDecimal rate=recorded==0?null:BigDecimal.valueOf(present*100).divide(BigDecimal.valueOf(recorded),1,RoundingMode.HALF_UP); return new AttendanceReport(result,recorded,rate,"Chỉ các lớp có quyền; tỷ lệ có mặt tính PRESENT + LATE trên các lượt đã ghi nhận");
 }
 public record AcademicReport(long assessmentCount,long publishedCount,long enteredScores,long publishedScores,BigDecimal averageScore,Map<String,Long> distribution,String formula) {}
 public AcademicReport academic(Long termId,Long classId,String subjectId,String assessmentType,UserPrincipal p) {
  school(p); var term=required(terms.findById(termId)); if(classId!=null&&!required(classes.findById(classId)).getAcademicYear().getId().equals(term.getAcademicYear().getId())) throw invalid("Lớp không thuộc năm học của học kỳ");
  if(assessmentType!=null&&!Set.of("ORAL","QUIZ15","TEST1","TX","MIDTERM","FINAL").contains(assessmentType)) throw invalid("Loại kiểm tra không hợp lệ");
  Map<String,Object> args=new HashMap<>(); args.put("term",termId); args.put("class",classId); args.put("subject",subjectId); args.put("type",assessmentType);
  String filter="a.term_id=:term and (cast(:class as bigint) is null or a.class_id=:class) and (cast(:subject as text) is null or a.subject_id=:subject) and (cast(:type as text) is null or a.assessment_type=:type or a.legacy_assessment_type=:type)";
  long total=count("select count(*) from assessments a where "+filter,args); long published=count("select count(*) from assessments a where a.is_published and "+filter,args); long scores=count("select count(*) from scores s join assessments a on a.id=s.assessment_id where "+filter,args);
  Map<String,Long> hist=new LinkedHashMap<>(); List.of("0–<5","5–<6.5","6.5–<8","8–10").forEach(b -> hist.put(b,0L));
  jdbc.query("select case when s.value<5 then '0–<5' when s.value<6.5 then '5–<6.5' when s.value<8 then '6.5–<8' else '8–10' end as band,count(*) as count from scores s join assessments a on a.id=s.assessment_id where a.is_published and s.value is not null and "+filter+" group by band",args,(org.springframework.jdbc.core.RowCallbackHandler) row -> hist.put(row.getString("band"),row.getLong("count")));
  var average=jdbc.queryForObject("select round(avg(s.value),1) from scores s join assessments a on a.id=s.assessment_id where a.is_published and s.value is not null and "+filter,args,BigDecimal.class);
  return new AcademicReport(total,published,scores,hist.values().stream().mapToLong(Long::longValue).sum(),average,hist,"Phổ điểm và trung bình cộng các điểm thành phần đã công bố theo bộ lọc; không phải trung bình môn hoặc xếp loại học bạ chính thức. Tiến độ nhập gồm cả cột nháp.");
 }
 public record StudentQuality(Long studentId,String studentCode,String fullName,String className,BigDecimal average,String classification) {}
 public static String classification(BigDecimal value) { return value==null?"CHUA_CO_DIEM":value.compareTo(new BigDecimal("8"))>=0?"TOT":value.compareTo(new BigDecimal("6.5"))>=0?"KHA":value.compareTo(new BigDecimal("5"))>=0?"DAT":"CAN_CO_GANG"; }
 public record PendingArticle(Long id,String title,String channel,String author,Instant updatedAt) {}
 public record SchoolSummary(String academicYearName,String termName,AttendanceReport attendance,Map<String,Long> quality,long studentCount,long pendingArticleCount,List<PendingArticle> pendingArticles) {}
 public SchoolSummary schoolSummary(Long termId,UserPrincipal p) {
  if(!access.global(p,"principal")) throw new AppException(HttpStatus.FORBIDDEN,"REPORT_FORBIDDEN","Cần vai trò Ban giám hiệu toàn trường");
  var term=required(terms.findById(termId)); var year=term.getAcademicYear();
  Map<String,Object> args=new HashMap<>(); args.put("term",termId); args.put("year",year.getId()); args.put("class",null); args.put("grade",null);
  Map<String,Long> bands=new LinkedHashMap<>(); List.of("TOT","KHA","DAT","CAN_CO_GANG","CHUA_CO_DIEM").forEach(b -> bands.put(b,0L));
  jdbc.query(QUALITY_CTE+"select band,count(*) as count from quality group by band",args,(org.springframework.jdbc.core.RowCallbackHandler) row -> bands.put(row.getString("band"),row.getLong("count")));
  long pending=count("select count(*) from content_posts where status='IN_REVIEW'",Map.of());
  var queue=jdbc.query("select p.id,p.title,p.channel,u.full_name,p.updated_at from content_posts p join users u on u.id=p.author_id where p.status='IN_REVIEW' order by p.updated_at,p.id limit 10",Map.of(),(r,i) -> new PendingArticle(r.getLong("id"),r.getString("title"),r.getString("channel"),r.getString("full_name"),r.getTimestamp("updated_at").toInstant()));
  return new SchoolSummary(year.getName(),term.getName(),attendance(year.getId(),null,term.getStartDate(),term.getEndDate(),p),bands,bands.values().stream().mapToLong(Long::longValue).sum(),pending,queue);
 }
 public Page<StudentQuality> quality(Long termId,Long classId,Integer grade,String band,int page,int size,UserPrincipal p) {
  school(p); var term=required(terms.findById(termId)); if(page<1||size<1||size>100) throw invalid("Phân trang không hợp lệ");
  Map<String,Object> args=new HashMap<>(); args.put("term",termId); args.put("year",term.getAcademicYear().getId()); args.put("class",classId); args.put("grade",grade); args.put("band",band); args.put("limit",size); args.put("offset",(page-1)*size);
  String cte=QUALITY_CTE;
  String filter=" where (cast(:band as text) is null or band=:band)"; long count=count(cte+"select count(*) from quality"+filter,args);
  var rows=jdbc.query(cte+"select * from quality"+filter+" order by student_code limit :limit offset :offset",args,(row,index) -> new StudentQuality(row.getLong("id"),row.getString("student_code"),row.getString("full_name"),row.getString("class_name"),row.getBigDecimal("mean"),row.getString("band"))); return new PageImpl<>(rows,PageRequest.of(page-1,size),count);
 }
 public record TeacherLoad(Long id,String fullName,long periods,long scheduledMinutes,String departments,Long academicYearId,BigDecimal targetPeriods,Integer minutesPerPeriod,BigDecimal equivalentPeriods,BigDecimal difference,String workloadStatus,long targetVersion) {}
 public List<TeacherLoad> teachers(LocalDate week,Long academicYearId,UserPrincipal p) {
  school(p); LocalDate start=(week==null?LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")):week).with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)); Instant from=start.atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(); Instant to=start.plusDays(7).atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
  var year=academicYearId==null?years.findByIsCurrentTrue().orElse(null):required(years.findById(academicYearId));
  boolean withinYear=year!=null&&!start.plusDays(6).isBefore(year.getStartDate())&&!start.isAfter(year.getEndDate());
  if(academicYearId!=null&&!withinYear) throw invalid("Tuần đã chọn không thuộc năm học báo cáo");
  Long targetYear=withinYear?year.getId():null; var args=new HashMap<String,Object>(); args.put("start",java.sql.Timestamp.from(from)); args.put("end",java.sql.Timestamp.from(to)); args.put("year",targetYear);
  return jdbc.query("select u.id,u.full_name,count(s.id) as periods,coalesce(sum(extract(epoch from(s.end_at-s.start_at))/60),0)::bigint as minutes,(select string_agg(d.name,', ' order by d.name) from department_members m join departments d on d.id=m.department_id where m.user_id=u.id) as departments,w.target_periods,w.minutes_per_period,w.version as target_version from users u join (select distinct user_id from user_role_scopes where role_id in ('teacher','gv_bomon','gv_chunhiem')) t on t.user_id=u.id left join school_schedules s on s.teacher_id=u.id and s.kind='TEACHING' and s.start_at>=:start and s.start_at<:end left join teacher_workload_targets w on w.teacher_id=u.id and w.academic_year_id=cast(:year as bigint) where u.status='ACTIVE' group by u.id,u.full_name,w.target_periods,w.minutes_per_period,w.version order by u.full_name",args,(r,i) -> {
   var target=r.getBigDecimal("target_periods"); var unit=r.getObject("minutes_per_period",Integer.class); var comparison=TeacherWorkloadService.compare(r.getLong("minutes"),target,unit);
   return new TeacherLoad(r.getLong("id"),r.getString("full_name"),r.getLong("periods"),r.getLong("minutes"),r.getString("departments"),targetYear,target,unit,comparison.equivalentPeriods(),comparison.difference(),comparison.status(),r.getLong("target_version"));
  });
 }
 public record AuditDto(Long id,OffsetDateTime occurredAt,String actorId,String actorRole,String action,String resourceType,String resourceId,String status,String clientIp,String payload,boolean payloadRestricted) {}
 public Page<AuditDto> audit(String action,String type,int page,int size,UserPrincipal p) {
  if(!access.global(p,"admin","principal")) throw new AppException(HttpStatus.FORBIDDEN,"AUDIT_FORBIDDEN","Không có quyền xem nhật ký hệ thống"); if(page<1||size<1||size>100) throw invalid("Phân trang không hợp lệ");
  return audit.findAll((Specification<AuditLog>)(root,q,cb) -> cb.and(action==null?cb.conjunction():cb.equal(root.get("action"),action),type==null?cb.conjunction():cb.equal(root.get("resourceType"),type)),PageRequest.of(page-1,size,Sort.by(Sort.Direction.DESC,"id"))).map(a -> {
   boolean restricted=a.getPayload()!=null&&!access.global(p,"principal")&&!"USER".equals(a.getResourceType());
   return new AuditDto(a.getId(),a.getOccurredAt(),a.getActorId(),a.getActorRole(),a.getAction(),a.getResourceType(),a.getResourceId(),a.getStatus(),a.getClientIp(),restricted?null:a.getPayload(),restricted);
  });
 }
}
