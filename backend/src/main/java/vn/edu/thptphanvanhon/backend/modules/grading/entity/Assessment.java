package vn.edu.thptphanvanhon.backend.modules.grading.entity;

import jakarta.persistence.*;
import lombok.*;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.ClassEntity;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Subject;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Term;

import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "assessments")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Assessment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "term_id", nullable = false)
    private Term term;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "class_id", nullable = false)
    private ClassEntity schoolClass;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "subject_id", nullable = false)
    private Subject subject;

    @Column(nullable = false, length = 128)
    private String title;

    @Column(name = "assessment_type", nullable = false, length = 16)
    private String assessmentType;

    @Column(name = "legacy_assessment_type", length = 16)
    private String legacyAssessmentType;

    @Column(nullable = false)
    @Builder.Default
    private short ordinal = 1;

    @Column(name = "scheduled_date")
    private LocalDate scheduledDate;

    @Column(name = "is_published", nullable = false)
    private boolean published;

    @Version
    private long version;

    @Builder.Default
    private Instant updatedAt = Instant.now();
}
