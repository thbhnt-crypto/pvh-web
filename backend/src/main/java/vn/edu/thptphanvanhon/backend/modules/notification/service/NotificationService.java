package vn.edu.thptphanvanhon.backend.modules.notification.service;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.notification.entity.Notification;
import vn.edu.thptphanvanhon.backend.modules.notification.repository.NotificationRepository;
import java.time.Instant;
import static vn.edu.thptphanvanhon.backend.modules.academic.service.AcademicService.*;
@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class NotificationService {
 private final NotificationRepository notifications;
 public Page<Notification> inbox(Boolean unread,int page,int size,UserPrincipal p) {
  if(page<1||size<1||size>100) throw invalid("Phân trang không hợp lệ");
  return notifications.findAll((Specification<Notification>)(root,q,cb) -> cb.and(cb.equal(root.get("recipientId"),p.getId()),unread==null?cb.conjunction():unread?cb.isNull(root.get("readAt")):cb.isNotNull(root.get("readAt"))),PageRequest.of(page-1,size,Sort.by(Sort.Direction.DESC,"id")));
 }
 public long unread(UserPrincipal p) { return notifications.countByRecipientIdAndReadAtIsNull(p.getId()); }
 @Transactional public Notification read(Long id,UserPrincipal p) { var n=required(notifications.findById(id)); if(!n.getRecipientId().equals(p.getId())) throw new AppException(HttpStatus.FORBIDDEN,"NOTIFICATION_FORBIDDEN","Không có quyền truy cập thông báo này"); if(n.getReadAt()==null) n.setReadAt(Instant.now()); return n; }
 @Transactional public int readAll(UserPrincipal p) { return notifications.readAll(p.getId()); }
}
