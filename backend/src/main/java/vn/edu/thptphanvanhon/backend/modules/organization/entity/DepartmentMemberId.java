package vn.edu.thptphanvanhon.backend.modules.organization.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.*;

import java.io.Serializable;

@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode
public class DepartmentMemberId implements Serializable {

    @Column(name = "department_id", length = 32)
    private String departmentId;

    @Column(name = "user_id")
    private Long userId;
}
