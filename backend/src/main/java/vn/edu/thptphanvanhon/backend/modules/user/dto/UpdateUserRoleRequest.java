package vn.edu.thptphanvanhon.backend.modules.user.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateUserRoleRequest {

    @NotNull(message = "Grants list cannot be null")
    private List<@Valid GrantDto> grants;
}
