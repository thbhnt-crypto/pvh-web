package vn.edu.thptphanvanhon.backend.modules.organization.dto;

import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DepartmentDto {
    private String id;
    private String code;
    private String name;
    private String type; // ADMINISTRATIVE, ACADEMIC
    private Long leaderId;
    private String description;
    private String contactEmail;
    private String contactPhone;
}
