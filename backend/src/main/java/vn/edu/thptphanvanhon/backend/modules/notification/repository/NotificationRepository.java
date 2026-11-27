package vn.edu.thptphanvanhon.backend.modules.notification.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.notification.entity.Notification;
public interface NotificationRepository extends JpaRepository<Notification,Long>,JpaSpecificationExecutor<Notification> {
 long countByRecipientIdAndReadAtIsNull(Long id);
 @Modifying @Query("update Notification n set n.readAt=CURRENT_TIMESTAMP where n.recipientId=:id and n.readAt is null") int readAll(Long id);
}
