package vn.edu.thptphanvanhon.backend.modules.notification.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;
@Entity @Table(name="mail_deliveries") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class MailDelivery {
 @Id @Builder.Default private UUID id=UUID.randomUUID(); private String recipient; private String subject;
 @Column(columnDefinition="TEXT") private String encryptedBody; @Builder.Default private String status="PENDING"; private int attempts;
 @Builder.Default private Instant nextAttemptAt=Instant.now(); private Instant expiresAt; @Builder.Default private Instant createdAt=Instant.now(); private Instant sentAt; private String lastError;
}
