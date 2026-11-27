package vn.edu.thptphanvanhon.backend.modules.auth.dto;

import lombok.*;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuthPrincipalDto {
    private Long id;
    private String username;
    private String email;
    private String fullName;
    private String status;
    private boolean mustChangePassword;
    private List<GrantDto> grants;
    private List<String> permissions;
}
