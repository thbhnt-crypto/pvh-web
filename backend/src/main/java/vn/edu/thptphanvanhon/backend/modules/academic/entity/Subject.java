package vn.edu.thptphanvanhon.backend.modules.academic.entity;

import jakarta.persistence.*;
import lombok.*;
import vn.edu.thptphanvanhon.backend.modules.organization.entity.Department;

import java.time.Instant;

@Entity
@Table(name = "subjects")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Subject {

    @Id
    @Column(length = 32)
    private String id; // Canonical code: TOAN, VAN, ANH, etc.

    @Column(nullable = false, length = 64)
    private String name;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "department_id")
    private Department department;

    @Column(nullable = false)
    @Builder.Default
    private int credits = 1;

    @Column(name = "weekly_periods", nullable = false)
    @Builder.Default
    private int weeklyPeriods = 2;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}
