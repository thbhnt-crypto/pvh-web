package vn.edu.thptphanvanhon.backend.modules.library.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.*;
@Entity @Table(name="documents") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class Document {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    private String title; private String category;
    @Column(length=4000) private String description;
    private UUID fileId; private Long authorId;
    @Builder.Default private String status="DRAFT";
    @Builder.Default private int revision=1;
    private Integer approvedRevision; private Long reviewerId;
    @Column(length=2000) private String reviewNotes;
    private Instant publishedAt; private Instant expiresAt;
    @Builder.Default private Instant updatedAt=Instant.now();
    @Version private long version;
    @ElementCollection @CollectionTable(name="document_access_rules",joinColumns=@JoinColumn(name="document_id"))
    @Builder.Default private Set<AccessRule> rules=new HashSet<>();
    @Embeddable @Data @NoArgsConstructor @AllArgsConstructor
    public static class AccessRule { @Column(name="scope_type") private String scopeType; @Column(name="scope_id") private String scopeId; }
}
