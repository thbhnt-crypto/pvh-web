package vn.edu.thptphanvanhon.backend.modules.organization.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class DepartmentDto {
    private String id;
    private String code;
    private String name;
    private String type; // ADMINISTRATIVE, ACADEMIC
    private Long leaderId;
    private String leaderName;
    private Integer memberCount;
    private String description;
    private String contactEmail;
    private String contactPhone;
}
