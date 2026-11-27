package vn.edu.thptphanvanhon.backend.modules.notification.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
@Component @RequiredArgsConstructor @ConditionalOnProperty(name="app.delivery.enabled",havingValue="true",matchIfMissing=true)
public class DeliveryScheduler {
 private final NotificationDispatcher notifications; private final MailQueue mail;
 @Scheduled(fixedDelayString="${app.delivery.notification-delay-ms:5000}") public void notifications() { notifications.dispatch(); }
 @Scheduled(fixedDelayString="${app.delivery.mail-delay-ms:10000}") public void mail() { mail.dispatch(); }
}
