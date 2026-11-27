package vn.edu.thptphanvanhon.backend.modules.organization.dto;

import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DepartmentMemberDto {
    private Long userId;
    private String fullName;
    private String roleInDept; // HEAD, DEPUTY, MEMBER
}
