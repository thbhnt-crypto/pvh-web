package vn.edu.thptphanvanhon.backend.modules.academic.entity;

import jakarta.persistence.*;
import lombok.*;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "students")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Student {

    @Id
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "id")
    private User user;

    @Column(name = "student_code", nullable = false, unique = true, length = 32)
    private String studentCode;

    @Column(name = "date_of_birth", nullable = false)
    private LocalDate dateOfBirth;

    @Column(nullable = false, length = 10)
    private String gender; // NAM, NU

    @Column(nullable = false, length = 32)
    @Builder.Default
    private String ethnicity = "Kinh";

    @Column(name = "birth_place", length = 128)
    private String birthPlace;

    @Column(columnDefinition = "TEXT")
    private String address;

    @Column(name = "enrollment_year", nullable = false)
    private int enrollmentYear;

    @Column(name = "identity_number", length = 20)
    private String identityNumber;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();

    @OneToMany(mappedBy = "student", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<Enrollment> enrollments = new ArrayList<>();
}
