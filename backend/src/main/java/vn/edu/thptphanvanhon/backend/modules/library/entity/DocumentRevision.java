package vn.edu.thptphanvanhon.backend.modules.library.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;
@Entity @Table(name="document_revisions") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class DocumentRevision {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    private Long documentId; private int revision; private String title;
    @Column(length=4000) private String description;
    private UUID fileId; @Column(columnDefinition="TEXT") private String accessSnapshot;
    private Long actorId; @Builder.Default private Instant createdAt=Instant.now();
}
