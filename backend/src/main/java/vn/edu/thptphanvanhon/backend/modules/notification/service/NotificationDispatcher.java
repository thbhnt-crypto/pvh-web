package vn.edu.thptphanvanhon.backend.modules.notification.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.edu.thptphanvanhon.backend.core.outbox.*;
import vn.edu.thptphanvanhon.backend.modules.notification.entity.Notification;
import vn.edu.thptphanvanhon.backend.modules.notification.repository.NotificationRepository;
import vn.edu.thptphanvanhon.backend.modules.learning.repository.*;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.*;
import vn.edu.thptphanvanhon.backend.modules.attendance.repository.LeaveRequestRepository;
import vn.edu.thptphanvanhon.backend.modules.administration.repository.AdministrativeRequestRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.*;
import java.time.Duration;
import java.util.*;
@Service @RequiredArgsConstructor
public class NotificationDispatcher {
 private final OutboxEventRepository events; private final NotificationRepository notifications; private final JdbcTemplate jdbc; private final MailQueue mail;
 private final UserRepository users; private final GuardianStudentLinkRepository guardians; private final ClassAssignmentRepository assignments; private final SubmissionRepository submissions; private final ScoreRepository scores; private final ScoreChangeRequestRepository scoreChanges; private final LeaveRequestRepository leaves; private final AdministrativeRequestRepository requests;
 private final vn.edu.thptphanvanhon.backend.modules.attendance.repository.AttendanceSessionRepository attendanceSessions;
 private final vn.edu.thptphanvanhon.backend.modules.attendance.repository.AttendanceRecordRepository attendanceRecords;
 private void student(Set<Long> ids,Long id) { ids.add(id); guardians.findByStudentId(id).stream().filter(l -> "VERIFIED".equals(l.getStatus())).forEach(l -> ids.add(l.getGuardian().getUser().getId())); }
 @Transactional public int dispatch() {
  int processed=0; for(var e:events.lockNotificationEvents()) {
   Set<Long> recipients=new HashSet<>(); String path="/portal"; String title="Thông tin tài khoản đã thay đổi";
   Long id=Long.valueOf(e.getAggregateId());
   switch(e.getEventType()) {
    case "PROCTORING_ASSIGNED" -> {
     title="Phân công coi thi mới hoặc được cập nhật";
     var assigned=jdbc.query("select s.teacher_id,(s.start_at at time zone 'Asia/Ho_Chi_Minh')::date as exam_date from school_schedules s join users u on u.id=s.teacher_id where s.id=? and s.kind='PROCTORING' and s.version=(cast(? as jsonb)->>'version')::bigint and u.status='ACTIVE' and exists(select 1 from user_role_scopes g where g.user_id=u.id and g.role_id in ('teacher','gv_bomon','gv_chunhiem','principal'))",(row,index) -> Map.entry(row.getLong("teacher_id"),row.getDate("exam_date").toLocalDate().toString()),id,e.getPayload());
     if(!assigned.isEmpty()) { recipients.add(assigned.getFirst().getKey()); path="/portal/so-diem?tab=proctoring&date="+assigned.getFirst().getValue(); }
    }
    case "ANNOUNCEMENT_PUBLISHED" -> {
     path="/tin-tuc?article="+id; title="Thông báo chính thức mới của nhà trường";
     recipients.addAll(jdbc.queryForList("select u.id from users u where u.status='ACTIVE' and exists(select 1 from user_role_scopes g where g.user_id=u.id and g.role_id in ('student','teacher','gv_bomon','gv_chunhiem','principal','giao_vu','giam_thi','van_phong','thu_thu','doan_truong','admin')) and exists(select 1 from content_posts p join content_categories c on c.id=p.category_id where p.id=? and p.channel='ANNOUNCEMENT' and p.status='PUBLISHED' and p.approved_revision=p.revision and p.revision=(cast(? as jsonb)->>'revision')::int and p.published_at<=now() and c.active)",Long.class,id,e.getPayload()));
    }
    case "ASSIGNMENT_CREATED","ASSIGNMENT_CANCELLED" -> { path="/portal/bai-tap"; title=e.getEventType().equals("ASSIGNMENT_CREATED")?"Bạn có bài tập mới":"Bài tập đã được hủy"; assignments.findById(id).ifPresent(a -> a.getStudents().forEach(s -> student(recipients,s))); }
    case "SUBMISSION_GRADED" -> { path="/portal/bai-tap"; title="Bài làm đã được chấm và nhận xét"; submissions.findById(id).ifPresent(s -> student(recipients,s.getStudentId())); }
    case "SCORES_PUBLISHED" -> { path="/portal/so-diem"; title="Có cột điểm mới được công bố"; scores.findByAssessmentId(id).forEach(s -> student(recipients,s.getStudent().getId())); }
    case "SCORE_CHANGE_APPROVED" -> { path="/portal/so-diem"; title="Điểm đã được điều chỉnh theo phê duyệt"; scoreChanges.findById(id).ifPresent(r -> { student(recipients,r.getScore().getStudent().getId()); recipients.add(r.getRequesterId()); }); }
    case "LEAVE_APPROVED","LEAVE_REJECTED" -> { path="/portal/diem-danh"; title="Đơn xin phép đã có kết quả xử lý"; leaves.findById(id).ifPresent(l -> { student(recipients,l.getStudentId()); recipients.add(l.getApplicantId()); }); }
    case "ATTENDANCE_LOCKED" -> { path="/portal/diem-danh"; title="Sổ điểm danh đã được xác nhận"; attendanceSessions.findById(id).ifPresent(s -> s.getRecords().forEach(r -> student(recipients,r.getStudent().getId()))); }
    case "ATTENDANCE_CORRECTED" -> { path="/portal/diem-danh"; title="Thông tin điểm danh đã được điều chỉnh"; attendanceRecords.findById(id).ifPresent(r -> student(recipients,r.getStudent().getId())); }
    case "ADMIN_REQUEST_UPDATED" -> { requests.findById(id).ifPresent(r -> mail.enqueue(r.getEmail(),"Hồ sơ hành chính đã được cập nhật","Hồ sơ của bạn đã có cập nhật. Vui lòng dùng mã biên nhận đã lưu để tra cứu trên cổng nhà trường.",Duration.ofDays(2))); }
    default -> { recipients.add(id); path="/ho-so"; }
   }
   String finalPath=path; String finalTitle=title;
   for(Long recipient:recipients) users.findById(recipient).ifPresent(u -> {
    notifications.save(Notification.builder().eventId(e.getId()).recipientId(recipient).title(finalTitle).body("Vui lòng mở phân hệ tương ứng để xem thông tin theo quyền của tài khoản.").targetPath(finalPath).build());
    mail.enqueue(u.getEmail(),finalTitle,"Có cập nhật trên cổng nhà trường. Đăng nhập và mở mục tương ứng để xem. Email không chứa điểm, bài làm hoặc thông tin hồ sơ cá nhân.",Duration.ofDays(2));
   });
   jdbc.update("insert into notification_event_receipts(event_id) values (?)",e.getId()); processed++;
  } notifications.flush(); return processed;
 }
}
