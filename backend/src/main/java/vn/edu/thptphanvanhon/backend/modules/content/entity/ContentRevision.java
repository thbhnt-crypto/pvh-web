package vn.edu.thptphanvanhon.backend.modules.content.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
@Entity @Table(name="content_revisions") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class ContentRevision {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    private Long postId;
    private int revision;
    private Long actorId;
    @Column(length=200) private String title;
    @Column(length=2000) private String summary;
    @Column(columnDefinition="TEXT") private String content;
    @Builder.Default private Instant createdAt=Instant.now();
}
