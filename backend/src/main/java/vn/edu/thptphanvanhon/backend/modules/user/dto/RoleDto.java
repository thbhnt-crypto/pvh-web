package vn.edu.thptphanvanhon.backend.modules.user.dto;

import lombok.*;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RoleDto {
    private String id;
    private String name;
    private List<String> permissions;
}
