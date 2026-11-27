package vn.edu.thptphanvanhon.backend.modules.academic.entity;

import jakarta.persistence.*;
import lombok.*;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;

import java.time.Instant;

@Entity
@Table(name = "classes", uniqueConstraints = {
        @UniqueConstraint(columnNames = {"academic_year_id", "name"})
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ClassEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "academic_year_id", nullable = false)
    private AcademicYear academicYear;

    @Column(nullable = false, length = 32)
    private String name;

    @Column(name = "grade_level", nullable = false)
    private int gradeLevel;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "homeroom_teacher_id")
    private User homeroomTeacher;

    @Column(name = "room_number", length = 32)
    private String roomNumber;

    @Column(name = "student_count", nullable = false)
    @Builder.Default
    private int studentCount = 0;

    @Column(name = "combination_id")
    private Long combinationId;

    @Column(name = "session", nullable = false, length = 10)
    @Builder.Default
    private String session = "MORNING";

    @Column(name = "room_id")
    private Long roomId;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();
}
