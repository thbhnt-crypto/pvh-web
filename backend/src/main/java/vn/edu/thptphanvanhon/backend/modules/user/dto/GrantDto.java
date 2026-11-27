package vn.edu.thptphanvanhon.backend.modules.user.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GrantDto implements java.io.Serializable {

    @NotBlank(message = "roleId is required")
    private String roleId;

    @NotBlank(message = "scopeType is required")
    private String scopeType; // GLOBAL, DEPARTMENT, CLASS, SUBJECT, STUDENT

    @NotBlank(message = "scopeId is required")
    private String scopeId; // '*', dept ID, class ID, etc.
}
