package vn.edu.thptphanvanhon.backend.modules.notification.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.beans.factory.annotation.Value;
import vn.edu.thptphanvanhon.backend.modules.notification.entity.MailDelivery;
import vn.edu.thptphanvanhon.backend.modules.notification.repository.MailDeliveryRepository;
import java.time.*;
import java.nio.charset.StandardCharsets;
@Service @RequiredArgsConstructor
public class MailQueue {
 private final MailDeliveryRepository deliveries; private final MailCipher cipher; private final JavaMailSender sender;
 @Value("${app.mail.from:noreply@thpt-phanvanhon.example}") private String from;
 @Transactional public void enqueue(String recipient,String subject,String body,Duration lifetime) {
  if(recipient==null||recipient.isBlank()||recipient.toLowerCase(java.util.Locale.ROOT).endsWith(".invalid")) return;
  deliveries.save(MailDelivery.builder().recipient(recipient).subject(subject).encryptedBody(cipher.encrypt(body)).expiresAt(Instant.now().plus(lifetime)).build());
 }
 public static long retrySeconds(int attempts) { return Math.min(3600,30L*(1L<<Math.min(attempts,7))); }
 @Transactional public int dispatch() {
  int sent=0; for(var item:deliveries.lockReady()) {
   if(!item.getExpiresAt().isAfter(Instant.now())) { item.setStatus("EXPIRED"); item.setEncryptedBody(""); continue; }
   item.setAttempts(item.getAttempts()+1);
   try {
    var mail=sender.createMimeMessage(); mail.setFrom(from); mail.setRecipients(jakarta.mail.Message.RecipientType.TO,item.getRecipient()); mail.setSubject(item.getSubject(),StandardCharsets.UTF_8.name()); mail.setText(cipher.decrypt(item.getEncryptedBody()),StandardCharsets.UTF_8.name()); mail.setHeader("Message-ID","<"+item.getId()+"@school-mail>"); sender.send(mail);
    item.setStatus("SENT"); item.setSentAt(Instant.now()); item.setEncryptedBody(""); item.setLastError(null); sent++;
   } catch(Exception e) { item.setLastError(e.getClass().getSimpleName()); item.setStatus(item.getAttempts()>=5?"DEAD":"RETRY"); item.setNextAttemptAt(Instant.now().plusSeconds(retrySeconds(item.getAttempts()))); if(item.getAttempts()>=5) item.setEncryptedBody(""); }
  } deliveries.flush(); return sent;
 }
}
