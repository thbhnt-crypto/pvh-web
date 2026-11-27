package vn.edu.thptphanvanhon.backend.modules.user.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "permissions")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Permission {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 32)
    private String module;

    @Column(nullable = false, length = 32)
    private String action;

    @Column(columnDefinition = "TEXT")
    private String description;
}
