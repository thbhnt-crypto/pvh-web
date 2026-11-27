package vn.edu.thptphanvanhon.backend.modules.content.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
@Entity @Table(name="content_approval_actions") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class ContentApprovalAction {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    private Long postId;
    private int revision;
    private Long actorId;
    @Column(length=32) private String action;
    @Column(length=2000) private String notes;
    @Builder.Default private Instant createdAt=Instant.now();
}
