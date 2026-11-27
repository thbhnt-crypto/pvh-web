package vn.edu.thptphanvanhon.backend.modules.grading.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "score_change_requests")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ScoreChangeRequest {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "score_id", nullable = false)
    private Score score;

    private long scoreVersion;

    @Column(precision = 3, scale = 1)
    private BigDecimal oldValue;

    @Column(precision = 3, scale = 1)
    private BigDecimal newValue;

    @Column(name = "old_comment_value", length = 16)
    private String oldCommentValue;

    @Column(name = "new_comment_value", length = 16)
    private String newCommentValue;

    @Column(length = 2000, nullable = false)
    private String reason;

    private Long requesterId;

    private UUID evidenceFileId;

    @Builder.Default
    @Column(length = 16, nullable = false)
    private String status = "PENDING";

    private Long reviewerId;

    @Column(length = 2000)
    private String reviewNotes;

    private Instant reviewedAt;

    @Builder.Default
    private Instant createdAt = Instant.now();

    @Version
    private long version;
}
