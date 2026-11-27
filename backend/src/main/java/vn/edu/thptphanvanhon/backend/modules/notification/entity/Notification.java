package vn.edu.thptphanvanhon.backend.modules.notification.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;
@Entity @Table(name="notifications") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class Notification {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 private UUID eventId; private Long recipientId; private String title; @Column(length=2000) private String body; private String targetPath;
 @Builder.Default private Instant createdAt=Instant.now(); private Instant readAt;
}
