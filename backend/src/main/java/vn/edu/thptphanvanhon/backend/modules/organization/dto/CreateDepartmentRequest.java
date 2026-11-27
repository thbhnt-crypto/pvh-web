package vn.edu.thptphanvanhon.backend.modules.organization.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateDepartmentRequest {

    @NotBlank(message = "Department id is required")
    private String id;

    @NotBlank(message = "Department code is required")
    private String code;

    @NotBlank(message = "Department name is required")
    private String name;

    @NotBlank(message = "Department type is required")
    private String type; // ADMINISTRATIVE, ACADEMIC

    private Long leaderId;
    private String description;
    private String contactEmail;
    private String contactPhone;
}
