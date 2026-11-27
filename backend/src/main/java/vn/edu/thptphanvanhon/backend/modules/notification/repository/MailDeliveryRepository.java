package vn.edu.thptphanvanhon.backend.modules.notification.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.notification.entity.MailDelivery;
import java.util.*;
public interface MailDeliveryRepository extends JpaRepository<MailDelivery,UUID> {
 @Query(value="select * from mail_deliveries where status in ('PENDING','RETRY') and (next_attempt_at<=now() or expires_at<=now()) order by next_attempt_at limit 10 for update skip locked",nativeQuery=true) List<MailDelivery> lockReady();
 long countByStatus(String status);
}
