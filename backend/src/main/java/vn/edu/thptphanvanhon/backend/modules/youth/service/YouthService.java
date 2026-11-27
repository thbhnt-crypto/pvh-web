package vn.edu.thptphanvanhon.backend.modules.youth.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.audit.*;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicAccess;
import vn.edu.thptphanvanhon.backend.modules.academic.repository.*;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;
import vn.edu.thptphanvanhon.backend.modules.youth.repository.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.*;
import vn.edu.thptphanvanhon.backend.modules.youth.dto.YouthDtos.*;
import vn.edu.thptphanvanhon.backend.modules.learning.dto.LearningDtos.RosterStudent;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.stream.Collectors;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;
import static vn.edu.thptphanvanhon.backend.modules.attendance.service.AttendanceService.version;

@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class YouthService {
 private final YouthBranchRepository branches; private final YouthMemberRepository members; private final YouthActivityRepository activities; private final ActivityAttendanceRepository attendance;
 private final EmulationLogRepository logs; private final HonorPeriodRepository honors; private final HonorNomineeRepository nominees; private final AchievementRepository achievements;
 private final AcademicYearRepository years; private final ClassEntityRepository classes; private final EnrollmentRepository enrollments; private final StudentRepository students; private final UserRepository users;
 private final AcademicAccess access; private final AuditService audit; private final OutboxService outbox; private final AuditLogRepository audits;
 public boolean manager(UserPrincipal p) { return access.global(p,"admin","principal","doan_truong"); }
 private boolean principal(UserPrincipal p) { return access.global(p,"principal"); }
 private void manage(UserPrincipal p) { if(!manager(p)) denied(); }
 private static void denied() { throw new AppException(HttpStatus.FORBIDDEN,"YOUTH_FORBIDDEN","Không có quyền quản lý dữ liệu Đoàn trường này"); }
 private boolean branchScope(YouthBranch b,UserPrincipal p) { return manager(p)||(Objects.equals(b.getSecretaryId(),p.getId())&&p.getGrants()!=null&&p.getGrants().stream().anyMatch(g -> "doan_truong".equals(g.getRoleId())&&"CLASS".equals(g.getScopeType())&&b.getClassId().toString().equals(g.getScopeId()))); }
 private PageRequest page(int page,int size) { if(page<1||size<1||size>100) throw invalid("Phân trang không hợp lệ"); return PageRequest.of(page-1,size,Sort.by(Sort.Direction.DESC,"id")); }
 private void event(UserPrincipal p,String action,String type,Long id) { audit.record(p.getId().toString(),"YOUTH",action,type,id.toString(),null,null,null,"SUCCESS"); outbox.publishEvent(action,type,id.toString(),"{}"); }
 private BranchDto branch(YouthBranch b) { var c=required(classes.findById(b.getClassId())); return new BranchDto(b.getId(),c.getId(),c.getName(),c.getGradeLevel(),c.getAcademicYear().getId(),b.getSecretaryId(),b.getSecretaryId()==null?null:required(users.findById(b.getSecretaryId())).getFullName(),b.getRating(),members.findByBranchId(b.getId()).stream().filter(m -> "ACTIVE".equals(m.getStatus())).count(),b.getVersion()); }
 public List<BranchDto> branches(Long year,UserPrincipal p) { return branches.findAll().stream().filter(b -> branchScope(b,p)||access.homeroom(p,b.getClassId())).map(this::branch).filter(b -> year==null||b.academicYearId().equals(year)).toList(); }
 @Transactional public BranchDto saveBranch(Long id,BranchInput r,UserPrincipal p) {
  manage(p); var c=required(classes.findById(r.classId())); var b=id==null?YouthBranch.builder().classId(r.classId()).build():required(branches.findById(id));
  if(id!=null) { version(r.version(),b.getVersion()); if(!b.getClassId().equals(r.classId())) throw invalid("Không đổi lớp của chi đoàn đã lập"); }
  if(r.secretaryId()!=null) { var u=required(users.findById(r.secretaryId())); if(!"ACTIVE".equals(u.getStatus())) throw invalid("Bí thư phải là tài khoản hoạt động"); var own=enrollments.findByStudentIdAndAcademicYearId(u.getId(),c.getAcademicYear().getId()); if(own.filter(e -> e.getClassEntity().getId().equals(c.getId())&&"STUDYING".equals(e.getStatus())).isEmpty()&&!access.global(UserPrincipal.create(u),"doan_truong","principal")) throw invalid("Bí thư phải thuộc lớp hoặc là cán bộ Đoàn"); }
  b.setSecretaryId(r.secretaryId()); b.setRating(r.rating()); branches.saveAndFlush(b); event(p,"YOUTH_BRANCH_SAVED","YOUTH_BRANCH",b.getId()); return branch(b);
 }
 public List<RosterStudent> candidates(Long branchId,UserPrincipal p) { var b=required(branches.findById(branchId)); if(!branchScope(b,p)&&!access.homeroom(p,b.getClassId())) denied(); return enrollments.findByClassEntityId(b.getClassId()).stream().filter(e -> "STUDYING".equals(e.getStatus())).map(e -> new RosterStudent(e.getStudent().getId(),e.getStudent().getStudentCode(),e.getStudent().getUser().getFullName())).toList(); }
 private MemberDto member(YouthMember m) { var s=required(students.findById(m.getStudentId())); var b=required(branches.findById(m.getBranchId())); return new MemberDto(m.getId(),s.getId(),s.getStudentCode(),s.getUser().getFullName(),b.getId(),required(classes.findById(b.getClassId())).getName(),m.getCardCode(),m.getJoinedDate(),m.getStatus(),m.getVersion()); }
 public Page<MemberDto> members(Long year,Long branchId,String search,String status,int page,int size,UserPrincipal p) {
  Set<Long> allowed=branches.findAll().stream().filter(b -> branchScope(b,p)&&(year==null||required(classes.findById(b.getClassId())).getAcademicYear().getId().equals(year))).map(YouthBranch::getId).collect(Collectors.toSet());
  return members.findAll((Specification<YouthMember>)(root,q,cb) -> {
   var predicates=new ArrayList<jakarta.persistence.criteria.Predicate>(); predicates.add(allowed.isEmpty()?cb.disjunction():root.get("branchId").in(allowed));
   if(branchId!=null) predicates.add(cb.equal(root.get("branchId"),branchId)); if(status!=null) predicates.add(cb.equal(root.get("status"),status));
   if(search!=null&&!search.isBlank()) { var s=q.subquery(Long.class); var st=s.from(vn.edu.thptphanvanhon.backend.modules.academic.entity.Student.class); s.select(st.get("id")).where(cb.or(cb.like(cb.lower(st.get("studentCode")),"%"+search.toLowerCase(Locale.ROOT)+"%"),cb.like(cb.lower(st.get("user").get("fullName")),"%"+search.toLowerCase(Locale.ROOT)+"%"))); predicates.add(cb.or(root.get("studentId").in(s),cb.like(cb.lower(root.get("cardCode")),"%"+search.toLowerCase(Locale.ROOT)+"%"))); }
   return cb.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
  },page(page,size)).map(this::member);
 }
 public boolean cardAvailable(String code,UserPrincipal p) { manage(p); return !members.existsByCardCodeIgnoreCase(code); }
 @Transactional public MemberDto saveMember(Long id,MemberInput r,UserPrincipal p) {
  manage(p); var b=required(branches.findById(r.branchId())); var c=required(classes.findById(b.getClassId())); required(students.findById(r.studentId()));
  var m=id==null?YouthMember.builder().studentId(r.studentId()).build():required(members.findById(id)); if(id!=null) { version(r.version(),m.getVersion()); if(!m.getStudentId().equals(r.studentId())) throw invalid("Không thay học sinh của hồ sơ đoàn viên"); }
  boolean retainingInactive=id!=null&&m.getBranchId().equals(r.branchId())&&!"ACTIVE".equals(r.status());
  if(!retainingInactive&&enrollments.findByStudentIdAndAcademicYearId(r.studentId(),c.getAcademicYear().getId()).filter(e -> e.getClassEntity().getId().equals(c.getId())&&(!"ACTIVE".equals(r.status())||"STUDYING".equals(e.getStatus()))).isEmpty()) throw invalid("Đoàn viên không còn học tại lớp của chi đoàn trong năm học");
  if(r.joinedDate().isAfter(LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")))) throw invalid("Ngày vào Đoàn không ở tương lai");
  m.setBranchId(r.branchId()); m.setCardCode(r.cardCode().trim()); m.setJoinedDate(r.joinedDate()); m.setStatus(r.status()); members.saveAndFlush(m); event(p,"YOUTH_MEMBER_SAVED","YOUTH_MEMBER",m.getId()); return member(m);
 }
 @Transactional public MemberDto archiveMember(Long id,long expected,UserPrincipal p) { manage(p); var m=required(members.findById(id)); version(expected,m.getVersion()); m.setStatus("INACTIVE"); members.saveAndFlush(m); event(p,"YOUTH_MEMBER_ARCHIVED","YOUTH_MEMBER",id); return member(m); }
 private ActivityDto activity(YouthActivity a) { return new ActivityDto(a.getId(),a.getAuthorId(),a.getTitle(),a.getDescription(),a.getStartsAt(),a.getEndsAt(),a.getLocation(),a.getStatus(),Set.copyOf(a.getBranches()),a.getSecretaryReviewer(),a.getPrincipalReviewer(),a.getReviewNotes(),a.getVersion()); }
 public Page<ActivityDto> activities(Long year,int page,UserPrincipal p) {
  var scoped=branches.findAll().stream().filter(b -> branchScope(b,p)&&(year==null||required(classes.findById(b.getClassId())).getAcademicYear().getId().equals(year))).map(YouthBranch::getId).toList();
  return activities.findAll((Specification<YouthActivity>)(root,q,cb) -> { if(manager(p)&&year==null) return cb.conjunction(); if(scoped.isEmpty()) return cb.disjunction(); q.distinct(true); var scope=root.join("branches").in(scoped); return manager(p)?scope:cb.and(scope,root.get("status").in("APPROVED","CANCELLED")); },page(page,20)).map(this::activity);
 }
 @Transactional public ActivityDto saveActivity(Long id,ActivityInput r,UserPrincipal p) {
  manage(p); if(!r.endsAt().isAfter(r.startsAt())) throw invalid("Giờ kết thúc phải sau giờ bắt đầu");
  var a=id==null?YouthActivity.builder().authorId(p.getId()).build():required(activities.findForUpdate(id)); if(id!=null) { version(r.version(),a.getVersion()); if(!Set.of("DRAFT","REJECTED").contains(a.getStatus())) throw invalid("Hoạt động đã gửi duyệt không được sửa trực tiếp"); }
  Set<Long> target=new HashSet<>(r.branchIds()); if(target.size()!=r.branchIds().size()) throw invalid("Chi đoàn bị lặp"); target.forEach(i -> required(branches.findById(i)));
  a.setTitle(r.title().trim()); a.setDescription(r.description()); a.setStartsAt(r.startsAt()); a.setEndsAt(r.endsAt()); a.setLocation(r.location()); a.getBranches().clear(); a.getBranches().addAll(target); a.setStatus("DRAFT"); a.setSecretaryReviewer(null); a.setPrincipalReviewer(null); a.setUpdatedAt(Instant.now()); activities.saveAndFlush(a); event(p,"YOUTH_ACTIVITY_SAVED","YOUTH_ACTIVITY",a.getId()); return activity(a);
 }
 public static String activityNext(String state,String action) { return switch(action) { case "SUBMIT" -> Set.of("DRAFT","REJECTED").contains(state)?"SUBMITTED":null; case "SECRETARY_APPROVE" -> "SUBMITTED".equals(state)?"SECRETARY_APPROVED":null; case "APPROVE" -> "SECRETARY_APPROVED".equals(state)?"APPROVED":null; case "REJECT" -> Set.of("SUBMITTED","SECRETARY_APPROVED").contains(state)?"REJECTED":null; case "CANCEL" -> !"CANCELLED".equals(state)?"CANCELLED":null; default -> null; }; }
 @Transactional public ActivityDto reviewActivity(Long id,ActivityReview r,UserPrincipal p) {
  manage(p); var a=required(activities.findForUpdate(id)); version(r.version(),a.getVersion()); var next=activityNext(a.getStatus(),r.action()); if(next==null) throw invalid("Hoạt động không cho phép bước duyệt này");
  if("SECRETARY_APPROVE".equals(r.action())&&!access.global(p,"doan_truong")) denied();
  if("APPROVE".equals(r.action())) { if(!principal(p)) denied(); if(Objects.equals(a.getSecretaryReviewer(),p.getId())||Objects.equals(a.getAuthorId(),p.getId())) throw invalid("BGH phê duyệt phải độc lập với người soạn và bí thư duyệt"); }
  if("REJECT".equals(r.action())&&!principal(p)&&!access.global(p,"doan_truong")) denied();
  if("SECRETARY_APPROVE".equals(r.action())) a.setSecretaryReviewer(p.getId()); if("APPROVE".equals(r.action())) { a.setPrincipalReviewer(p.getId()); for(Long branch:a.getBranches()) for(var m:members.findByBranchId(branch)) if("ACTIVE".equals(m.getStatus())) attendance.save(ActivityAttendance.builder().activityId(id).memberId(m.getId()).branchId(branch).actorId(p.getId()).build()); }
  a.setStatus(next); a.setReviewNotes(r.notes()); a.setUpdatedAt(Instant.now()); activities.saveAndFlush(a); event(p,"YOUTH_ACTIVITY_"+r.action(),"YOUTH_ACTIVITY",id); return activity(a);
 }
 private boolean attendanceScope(ActivityAttendance m,UserPrincipal p) { return branchScope(required(branches.findById(m.getBranchId())),p); }
 public ActivityRoster roster(Long id,UserPrincipal p) { var a=required(activities.findById(id)); var rows=attendance.findByActivityId(id).stream().filter(r -> attendanceScope(r,p)).map(r -> { var m=required(members.findById(r.getMemberId())); var s=required(students.findById(m.getStudentId())); return new AttendanceDto(m.getId(),s.getStudentCode(),s.getUser().getFullName(),r.getBranchId(),r.getStatus(),r.getNotes(),r.getVersion()); }).toList(); if(!manager(p)&&rows.isEmpty()) denied(); return new ActivityRoster(a.getVersion(),rows); }
 @Transactional public ActivityRoster saveAttendance(Long id,AttendanceBatch r,UserPrincipal p) {
  var a=required(activities.findForUpdate(id)); version(r.version(),a.getVersion()); if(!"APPROVED".equals(a.getStatus())) throw invalid("Chỉ điểm danh hoạt động đã được BGH duyệt");
  var existing=attendance.findByActivityId(id).stream().collect(Collectors.toMap(ActivityAttendance::getMemberId,x -> x)); Set<Long> seen=new HashSet<>();
  for(var input:r.records()) { if(!seen.add(input.memberId())) throw invalid("Đoàn viên bị lặp trong batch"); var record=existing.get(input.memberId()); if(record==null) throw invalid("Đoàn viên không có trong roster đã duyệt"); if(!attendanceScope(record,p)) denied(); version(input.version(),record.getVersion()); }
  for(var input:r.records()) { var record=existing.get(input.memberId()); record.setStatus(input.status()); record.setNotes(input.notes()); record.setActorId(p.getId()); record.setUpdatedAt(Instant.now()); }
  a.setUpdatedAt(Instant.now()); attendance.flush(); activities.saveAndFlush(a); event(p,"YOUTH_ATTENDANCE_SAVED","YOUTH_ACTIVITY",id); return roster(id,p);
 }
 public static LocalDate monday(LocalDate date) { return date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)); }
 @Transactional public EmulationLog addPoints(EmulationInput r,UserPrincipal p) {
  if(!access.global(p,"doan_truong","giam_thi","principal")) denied(); if(r.requestId()==null) throw invalid("Thiếu mã yêu cầu ghi nhận điểm");
  // Lock the actor before lookup so concurrent retries cannot both insert the same request.
  required(users.findForUpdate(p.getId()));
  var existing=logs.findByActorIdAndRequestId(p.getId(),r.requestId());
  if(existing.isPresent()) {
   var old=existing.get(); if(!Objects.equals(old.getClassId(),r.classId())||!Objects.equals(old.getWeekStart(),r.weekStart())||old.getPoints()!=r.points()||!Objects.equals(old.getReason(),r.reason().trim())) throw new AppException(HttpStatus.CONFLICT,"EMULATION_REQUEST_CONFLICT","Mã yêu cầu đã được dùng với nội dung ghi điểm khác");
   return old;
  }
  if(r.points()==0||!r.weekStart().equals(monday(r.weekStart()))) throw invalid("Điểm khác 0; ngày tuần phải là thứ Hai");
  var c=required(classes.findById(r.classId())); if(r.weekStart().isBefore(monday(c.getAcademicYear().getStartDate()))||r.weekStart().isAfter(c.getAcademicYear().getEndDate())) throw invalid("Tuần nằm ngoài năm học của lớp");
  var log=logs.saveAndFlush(EmulationLog.builder().classId(r.classId()).weekStart(r.weekStart()).points(r.points()).reason(r.reason().trim()).actorId(p.getId()).requestId(r.requestId()).build()); event(p,"YOUTH_EMULATION_ADJUSTED","YOUTH_EMULATION",log.getId()); return log;
 }
 public static List<Ranking> rank(List<Ranking> values) { var sorted=values.stream().sorted(Comparator.comparingLong(Ranking::total).reversed().thenComparing(Ranking::className)).toList(); List<Ranking> result=new ArrayList<>(); long prior=Long.MIN_VALUE; int rank=0; for(int i=0;i<sorted.size();i++) { var v=sorted.get(i); if(i==0||v.total()!=prior) rank=i+1; result.add(new Ranking(v.classId(),v.className(),rank,v.basePoints(),v.adjustment(),v.total())); prior=v.total(); } return result; }
 public List<Ranking> ranking(Long year,LocalDate week,UserPrincipal p) {
  required(years.findById(year)); if(week!=null&&!week.equals(monday(week))) throw invalid("Tuần phải bắt đầu thứ Hai");
  var cs=classes.findByAcademicYearId(year); List<Ranking> result=new ArrayList<>();
  for(var c:cs) { long change=logs.findAll((Specification<EmulationLog>)(root,q,cb) -> cb.and(cb.equal(root.get("classId"),c.getId()),week==null?cb.conjunction():cb.equal(root.get("weekStart"),week))).stream().mapToLong(EmulationLog::getPoints).sum(); int base=100; result.add(new Ranking(c.getId(),c.getName(),0,base,change,base+change)); } return rank(result);
 }
 public List<EmulationLog> pointHistory(Long classId,LocalDate week,UserPrincipal p) { var b=branches.findByClassId(classId); if(!manager(p)&&!access.global(p,"giam_thi")&&!access.homeroom(p,classId)&&b.filter(x -> branchScope(x,p)).isEmpty()) denied(); return logs.findAll((Specification<EmulationLog>)(root,q,cb) -> cb.and(cb.equal(root.get("classId"),classId),week==null?cb.conjunction():cb.equal(root.get("weekStart"),week)),Sort.by(Sort.Direction.DESC,"createdAt")); }
 private HonorDto honor(HonorPeriod h) { return new HonorDto(h.getId(),h.getAcademicYearId(),h.getTitle(),h.getAwardTitle(),h.getStatus(),h.getAuthorId(),h.getReviewerId(),h.getReviewNotes(),h.getPublishedAt(),nominees.findByPeriodIdOrderByRankAsc(h.getId()).stream().map(n -> { var s=required(students.findById(n.getStudentId())); return new NomineeDto(s.getId(),s.getStudentCode(),s.getUser().getFullName(),n.getReason(),n.getRank()); }).toList(),h.getVersion()); }
 public Page<HonorDto> honors(Long year,int page,UserPrincipal p) { return honors.findAll((Specification<HonorPeriod>)(root,q,cb) -> cb.and(year==null?cb.conjunction():cb.equal(root.get("academicYearId"),year),manager(p)?cb.conjunction():cb.or(cb.equal(root.get("authorId"),p.getId()),cb.equal(root.get("status"),"PUBLISHED"))),page(page,20)).map(this::honor); }
 @Transactional public HonorDto saveHonor(Long id,HonorInput r,UserPrincipal p) {
  if(!manager(p)&&!access.role(p,"gv_chunhiem")) denied(); required(years.findById(r.academicYearId())); var h=id==null?HonorPeriod.builder().authorId(p.getId()).build():required(honors.findForUpdate(id));
  if(id!=null) { if(!manager(p)&&!h.getAuthorId().equals(p.getId())) denied(); version(r.version(),h.getVersion()); if(!Set.of("DRAFT","REJECTED","WITHDRAWN").contains(h.getStatus())) throw invalid("Đề cử đã gửi duyệt không được sửa trực tiếp"); }
  Set<Long> ids=new HashSet<>(); Set<Integer> ranks=new HashSet<>(); for(var n:r.nominees()) { if(!ids.add(n.studentId())||!ranks.add(n.rank())) throw invalid("Trùng học sinh hoặc thứ hạng"); var e=required(enrollments.findByStudentIdAndAcademicYearId(n.studentId(),r.academicYearId())); if(!manager(p)&&!access.homeroom(p,e.getClassEntity().getId())) denied(); }
  h.setAcademicYearId(r.academicYearId()); h.setTitle(r.title()); h.setAwardTitle(r.awardTitle()); h.setStatus("DRAFT"); h.setReviewerId(null); h.setPublishedAt(null); honors.saveAndFlush(h); nominees.deleteByPeriodId(h.getId()); nominees.flush(); for(var n:r.nominees()) nominees.save(HonorNominee.builder().periodId(h.getId()).studentId(n.studentId()).reason(n.reason()).rank(n.rank()).build()); event(p,"HONOR_DRAFT_SAVED","HONOR_PERIOD",h.getId()); return honor(h);
 }
 public static String honorNext(String state,String action) { return switch(action) { case "SUBMIT" -> Set.of("DRAFT","REJECTED","WITHDRAWN").contains(state)?"SUBMITTED":null; case "APPROVE" -> "SUBMITTED".equals(state)?"APPROVED":null; case "REJECT" -> "SUBMITTED".equals(state)?"REJECTED":null; case "PUBLISH" -> "APPROVED".equals(state)?"PUBLISHED":null; case "WITHDRAW" -> Set.of("APPROVED","PUBLISHED").contains(state)?"WITHDRAWN":null; default -> null; }; }
 @Transactional public HonorDto reviewHonor(Long id,HonorReview r,UserPrincipal p) {
  var h=required(honors.findForUpdate(id)); version(r.version(),h.getVersion()); var next=honorNext(h.getStatus(),r.action()); if(next==null) throw invalid("Bước bình xét không hợp lệ");
  if("SUBMIT".equals(r.action())) { if(!manager(p)&&!h.getAuthorId().equals(p.getId())) denied(); } else { if(!principal(p)) denied(); if(Set.of("APPROVE","REJECT").contains(r.action())&&h.getAuthorId().equals(p.getId())) throw invalid("Không tự duyệt bảng vàng do mình soạn"); h.setReviewerId(p.getId()); }
  h.setStatus(next); h.setReviewNotes(r.notes()); if("PUBLISHED".equals(next)) h.setPublishedAt(Instant.now()); honors.saveAndFlush(h); event(p,"HONOR_"+r.action(),"HONOR_PERIOD",id); return honor(h);
 }
 public List<AchievementDto> achievements(UserPrincipal p) { return achievements.findAll(Sort.by(Sort.Direction.DESC,"awardedOn")).stream().filter(a -> !a.isWithdrawn()||principal(p)).map(a -> new AchievementDto(a.getId(),a.getTitle(),a.getDescription(),a.getAwardedOn(),a.isWithdrawn(),a.getVersion())).toList(); }
 @Transactional public AchievementDto saveAchievement(Long id,AchievementInput r,UserPrincipal p) { if(!principal(p)) denied(); var a=id==null?SchoolAchievement.builder().authorId(p.getId()).build():required(achievements.findById(id)); if(id!=null) version(r.version(),a.getVersion()); a.setTitle(r.title()); a.setDescription(r.description()); a.setAwardedOn(r.awardedOn()); achievements.saveAndFlush(a); event(p,"ACHIEVEMENT_SAVED","SCHOOL_ACHIEVEMENT",a.getId()); return new AchievementDto(a.getId(),a.getTitle(),a.getDescription(),a.getAwardedOn(),a.isWithdrawn(),a.getVersion()); }
 @Transactional public void withdrawAchievement(Long id,long expected,UserPrincipal p) { if(!principal(p)) denied(); var a=required(achievements.findById(id)); version(expected,a.getVersion()); a.setWithdrawn(true); event(p,"ACHIEVEMENT_WITHDRAWN","SCHOOL_ACHIEVEMENT",id); }
 public Overview overview(Long year,UserPrincipal p) {
  manage(p); var bs=branches.findAll().stream().filter(b -> year==null||required(classes.findById(b.getClassId())).getAcademicYear().getId().equals(year)).toList(); Set<Long> ids=bs.stream().map(YouthBranch::getId).collect(Collectors.toSet());
  var ms=members.findAll().stream().filter(m -> ids.contains(m.getBranchId())&&"ACTIVE".equals(m.getStatus())).toList(); Map<Integer,Long> grades=ms.stream().collect(Collectors.groupingBy(m -> required(classes.findById(required(branches.findById(m.getBranchId())).getClassId())).getGradeLevel(),Collectors.counting()));
  var relevant=activities.findAll().stream().filter(a -> a.getBranches().stream().anyMatch(ids::contains)).toList(); Set<Long> acts=relevant.stream().map(YouthActivity::getId).collect(Collectors.toSet()); var counts=attendance.findAll().stream().filter(a -> acts.contains(a.getActivityId())&&ids.contains(a.getBranchId())).collect(Collectors.groupingBy(a -> a.getStatus()==null?"UNRECORDED":a.getStatus(),Collectors.counting()));
  return new Overview(bs.size(),ms.size(),relevant.stream().filter(a -> Set.of("SUBMITTED","SECRETARY_APPROVED").contains(a.getStatus())).count(),relevant.stream().filter(a -> "APPROVED".equals(a.getStatus())).count(),grades,counts);
 }
 public Page<AuditLog> audit(int page,UserPrincipal p) { manage(p); return audits.findByActorRole("YOUTH",this.page(page,20)); }
}

