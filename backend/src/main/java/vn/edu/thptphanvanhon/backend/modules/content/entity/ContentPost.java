package vn.edu.thptphanvanhon.backend.modules.content.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;
@Entity @Table(name="content_posts") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class ContentPost {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    private Long authorId;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="category_id",nullable=false) private ContentCategory category;
    @Column(length=32,nullable=false) private String channel;
    @Column(length=200,nullable=false) private String title;
    @Column(length=240,nullable=false) private String slug;
    @Column(length=2000,nullable=false) private String summary;
    @Column(columnDefinition="TEXT",nullable=false) private String content;
    @Column(length=512) private String sourceUrl;
    private UUID imageFileId;
    @Column(name="is_featured") private boolean featured;
    @Builder.Default @Column(length=16) private String urgency="NORMAL";
    @Builder.Default @Column(length=32) private String status="DRAFT";
    @Builder.Default private int revision=1;
    private Integer approvedRevision;
    private Instant scheduledAt;
    private Instant publishedAt;
    @Version private long version;
    @Builder.Default private Instant updatedAt=Instant.now();
}
