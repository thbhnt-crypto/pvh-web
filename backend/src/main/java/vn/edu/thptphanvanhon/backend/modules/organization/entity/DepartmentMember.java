package vn.edu.thptphanvanhon.backend.modules.organization.entity;

import jakarta.persistence.*;
import lombok.*;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;

import java.time.Instant;

@Entity
@Table(name = "department_members")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DepartmentMember {

    @EmbeddedId
    private DepartmentMemberId id;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("departmentId")
    @JoinColumn(name = "department_id")
    private Department department;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("userId")
    @JoinColumn(name = "user_id")
    private User user;

    @Column(name = "role_in_dept", nullable = false, length = 32)
    @Builder.Default
    private String roleInDept = "MEMBER"; // HEAD, DEPUTY, MEMBER

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}
