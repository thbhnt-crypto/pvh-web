package vn.edu.thptphanvanhon.backend.modules.user.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateUserRequest {
    @Size(min = 1, max = 128)
    @Pattern(regexp = ".*\\S.*", message = "Họ tên không được để trống")
    private String fullName;

    @Email(message = "Invalid email format")
    @Size(min = 1, max = 128)
    private String email;

    @Pattern(regexp = "ACTIVE|DISABLED|LOCKED|PENDING_VERIFICATION")
    private String status;
}
