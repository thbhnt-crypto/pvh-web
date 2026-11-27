package vn.edu.thptphanvanhon.backend.modules.user.dto;

import lombok.*;

import java.time.Instant;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserDto {
    private Long id;
    private String username;
    private String email;
    private String fullName;
    private String status;
    private boolean mustChangePassword;
    private List<GrantDto> grants;
    private List<String> permissions;
    private Instant createdAt;
}
