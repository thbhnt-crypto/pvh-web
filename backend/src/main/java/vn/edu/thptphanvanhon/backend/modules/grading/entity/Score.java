package vn.edu.thptphanvanhon.backend.modules.grading.entity;

import jakarta.persistence.*;
import lombok.*;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Student;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "scores")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Score {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assessment_id", nullable = false)
    private Assessment assessment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    @Column(precision = 3, scale = 1)
    private BigDecimal value;

    @Column(nullable = false)
    @Builder.Default
    private short attempt = 1;

    @Column(name = "absence_type", nullable = false, length = 16)
    @Builder.Default
    private String absenceType = "NONE";

    @Column(name = "absence_reason", length = 500)
    private String absenceReason;

    @Column(name = "comment_value", length = 16)
    private String commentValue;

    @Column(name = "entered_by")
    private Long enteredBy;

    @Column(name = "entered_at", nullable = false)
    @Builder.Default
    private Instant enteredAt = Instant.now();

    @Version
    private long version;
}
