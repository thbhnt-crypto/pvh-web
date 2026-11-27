package vn.edu.thptphanvanhon.backend.modules.organization.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateDepartmentMembersRequest {

    @NotNull(message = "Members list cannot be null")
    private List<@Valid MemberItem> members;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MemberItem {
        @NotNull(message = "userId is required")
        private Long userId;

        @NotBlank(message = "roleInDept is required")
        private String roleInDept; // HEAD, DEPUTY, MEMBER
    }
}
