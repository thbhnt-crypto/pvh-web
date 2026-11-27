package vn.edu.thptphanvanhon.backend.modules.grading.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "gradebooks")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Gradebook {
    @EmbeddedId
    private GradebookId id;

    @Column(nullable = false, length = 16)
    @Builder.Default
    private String status = "OPEN";

    @Version
    private long version;

    @Column(name = "locked_at")
    private Instant lockedAt;

    @Column(name = "published_at")
    private Instant publishedAt;
}
