package vn.edu.thptphanvanhon.backend.modules.notification;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.edu.thptphanvanhon.backend.core.outbox.*;
import vn.edu.thptphanvanhon.backend.modules.notification.service.*;
import vn.edu.thptphanvanhon.backend.modules.notification.entity.Notification;
import vn.edu.thptphanvanhon.backend.modules.notification.repository.NotificationRepository;
import vn.edu.thptphanvanhon.backend.modules.learning.repository.*;
import vn.edu.thptphanvanhon.backend.modules.grading.repository.*;
import vn.edu.thptphanvanhon.backend.modules.attendance.repository.*;
import vn.edu.thptphanvanhon.backend.modules.administration.repository.AdministrativeRequestRepository;
import vn.edu.thptphanvanhon.backend.modules.user.repository.*;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import java.util.*;
import org.springframework.jdbc.core.RowMapper;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;

@ExtendWith(MockitoExtension.class)
class NotificationDispatcherTest {
 @Mock OutboxEventRepository events; @Mock NotificationRepository notifications; @Mock JdbcTemplate jdbc; @Mock MailQueue mail;
 @Mock UserRepository users; @Mock GuardianStudentLinkRepository guardians; @Mock ClassAssignmentRepository assignments; @Mock SubmissionRepository submissions;
 @Mock ScoreRepository scores; @Mock ScoreChangeRequestRepository scoreChanges; @Mock LeaveRequestRepository leaves; @Mock AdministrativeRequestRepository requests;
 @Mock AttendanceSessionRepository attendanceSessions; @Mock AttendanceRecordRepository attendanceRecords;
 @InjectMocks NotificationDispatcher dispatcher;
 @Test void announcementCreatesGenericNoticesOnlyForCurrentAuthorizedRecipients() {
  var event=OutboxEvent.builder().id(UUID.randomUUID()).eventType("ANNOUNCEMENT_PUBLISHED").aggregateId("27").payload("{\"revision\":3}").build();
  when(events.lockNotificationEvents()).thenReturn(List.of(event));
  when(jdbc.queryForList(anyString(),eq(Long.class),eq(27L),eq(event.getPayload()))).thenReturn(List.of(10L,11L));
  for(long id:List.of(10L,11L)) when(users.findById(id)).thenReturn(Optional.of(User.builder().id(id).email("demo"+id+"@example.test").build()));
  assertEquals(1,dispatcher.dispatch());
  var saved=ArgumentCaptor.forClass(Notification.class); verify(notifications,times(2)).save(saved.capture());
  assertTrue(saved.getAllValues().stream().allMatch(n -> n.getTargetPath().equals("/tin-tuc?article=27") && n.getTitle().equals("Thông báo chính thức mới của nhà trường")));
  verify(jdbc).update("insert into notification_event_receipts(event_id) values (?)",event.getId());
 }
 @Test void withdrawnOrSupersededAnnouncementIsConsumedWithoutDelivering() {
  var event=OutboxEvent.builder().id(UUID.randomUUID()).eventType("ANNOUNCEMENT_PUBLISHED").aggregateId("27").payload("{\"revision\":3}").build();
  when(events.lockNotificationEvents()).thenReturn(List.of(event));
  when(jdbc.queryForList(anyString(),eq(Long.class),eq(27L),eq(event.getPayload()))).thenReturn(List.of());
  assertEquals(1,dispatcher.dispatch()); verify(notifications,never()).save(any()); verifyNoInteractions(mail,users);
  verify(jdbc).update("insert into notification_event_receipts(event_id) values (?)",event.getId());
 }
 @Test void currentProctoringAssignmentLinksToItsVietnamWeek() {
  var event=OutboxEvent.builder().id(UUID.randomUUID()).eventType("PROCTORING_ASSIGNED").aggregateId("27").payload("{\"version\":2}").build();
  when(events.lockNotificationEvents()).thenReturn(List.of(event));
  when(jdbc.query(anyString(),ArgumentMatchers.<RowMapper<Map.Entry<Long,String>>>any(),eq(27L),eq(event.getPayload()))).thenReturn(List.of(Map.entry(10L,"2026-12-15")));
  when(users.findById(10L)).thenReturn(Optional.of(User.builder().id(10L).email("demo@example.test").build()));
  assertEquals(1,dispatcher.dispatch()); var saved=ArgumentCaptor.forClass(Notification.class); verify(notifications).save(saved.capture());
  assertEquals("/portal/so-diem?tab=proctoring&date=2026-12-15",saved.getValue().getTargetPath()); assertEquals(10L,saved.getValue().getRecipientId());
 }
 @Test void supersededProctoringEventDoesNotNotifyPreviousTeacher() {
  var event=OutboxEvent.builder().id(UUID.randomUUID()).eventType("PROCTORING_ASSIGNED").aggregateId("27").payload("{\"version\":1}").build();
  when(events.lockNotificationEvents()).thenReturn(List.of(event));
  when(jdbc.query(anyString(),ArgumentMatchers.<RowMapper<Map.Entry<Long,String>>>any(),eq(27L),eq(event.getPayload()))).thenReturn(List.of());
  assertEquals(1,dispatcher.dispatch()); verify(notifications,never()).save(any()); verifyNoInteractions(users,mail);
 }
}
