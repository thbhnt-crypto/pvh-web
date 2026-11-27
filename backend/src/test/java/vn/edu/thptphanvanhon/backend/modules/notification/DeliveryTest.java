package vn.edu.thptphanvanhon.backend.modules.notification;
import org.junit.jupiter.api.*;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import vn.edu.thptphanvanhon.backend.modules.notification.service.*;
import vn.edu.thptphanvanhon.backend.modules.notification.entity.*;
import vn.edu.thptphanvanhon.backend.modules.notification.repository.*;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import org.springframework.test.util.ReflectionTestUtils;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class DeliveryTest {
 final MailCipher cipher=new MailCipher("test-secret-that-is-long-enough-for-mail");
 @Test void encryptionHasRandomNonceAndRejectsTampering() {
  var first=cipher.encrypt("reset-secret-token"); assertNotEquals(first,cipher.encrypt("reset-secret-token")); assertFalse(first.contains("reset-secret-token")); assertEquals("reset-secret-token",cipher.decrypt(first));
  var bytes=Base64.getDecoder().decode(first); bytes[15]^=1; assertThrows(IllegalStateException.class,() -> cipher.decrypt(Base64.getEncoder().encodeToString(bytes)));
 }
 @Test void smtpFailureRetainsEncryptedMailForRetryThenBecomesDead() {
  var repo=mock(MailDeliveryRepository.class); var smtp=mock(JavaMailSender.class); var service=new MailQueue(repo,cipher,smtp); ReflectionTestUtils.setField(service,"from","noreply@example.org");
  var item=MailDelivery.builder().recipient("user@example.org").subject("Thông báo").encryptedBody(cipher.encrypt("private token")).expiresAt(Instant.now().plusSeconds(600)).build();
  when(repo.lockReady()).thenReturn(List.of(item)); when(smtp.createMimeMessage()).thenAnswer(i -> new MimeMessage((Session)null)); doThrow(new MailSendException("sensitive SMTP message")).when(smtp).send(any(MimeMessage.class));
  assertEquals(0,service.dispatch()); assertEquals("RETRY",item.getStatus()); assertEquals("private token",cipher.decrypt(item.getEncryptedBody())); assertEquals("MailSendException",item.getLastError()); assertTrue(item.getNextAttemptAt().isAfter(Instant.now()));
  item.setAttempts(4); service.dispatch(); assertEquals("DEAD",item.getStatus()); assertEquals("",item.getEncryptedBody());
 }
 @Test void expirationNeverSendsAndSuccessErasesBody() {
  var repo=mock(MailDeliveryRepository.class); var smtp=mock(JavaMailSender.class); var service=new MailQueue(repo,cipher,smtp); ReflectionTestUtils.setField(service,"from","noreply@example.org");
  var expired=MailDelivery.builder().encryptedBody(cipher.encrypt("expired")).expiresAt(Instant.now().minusSeconds(1)).build(); when(repo.lockReady()).thenReturn(List.of(expired)); service.dispatch(); assertEquals("EXPIRED",expired.getStatus()); assertEquals("",expired.getEncryptedBody()); verifyNoInteractions(smtp);
  var ready=MailDelivery.builder().recipient("user@example.org").subject("Hi").encryptedBody(cipher.encrypt("hello")).expiresAt(Instant.now().plusSeconds(600)).build(); when(repo.lockReady()).thenReturn(List.of(ready)); when(smtp.createMimeMessage()).thenReturn(new MimeMessage((Session)null)); assertEquals(1,service.dispatch()); assertEquals("SENT",ready.getStatus()); assertNotNull(ready.getSentAt()); assertEquals("",ready.getEncryptedBody());
 }
 @Test void emptyAndSyntheticAddressesAreNotQueued() { var repo=mock(MailDeliveryRepository.class); var service=new MailQueue(repo,cipher,mock(JavaMailSender.class)); for(var email:List.of(""," ","student@demo.invalid")) service.enqueue(email,"x","x",Duration.ofHours(1)); verifyNoInteractions(repo); }
 @Test void readIsIdempotentAndRecipientScoped() {
  var repo=mock(NotificationRepository.class); var service=new NotificationService(repo); var n=Notification.builder().id(1L).recipientId(20L).build(); when(repo.findById(1L)).thenReturn(Optional.of(n));
  assertThrows(AppException.class,() -> service.read(1L,UserPrincipal.builder().id(21L).build())); assertNull(n.getReadAt()); service.read(1L,UserPrincipal.builder().id(20L).build()); var time=n.getReadAt(); service.read(1L,UserPrincipal.builder().id(20L).build()); assertEquals(time,n.getReadAt());
 }
}
