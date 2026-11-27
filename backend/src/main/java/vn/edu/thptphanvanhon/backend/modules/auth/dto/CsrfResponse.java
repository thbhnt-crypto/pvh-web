package vn.edu.thptphanvanhon.backend.modules.auth.dto;

import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CsrfResponse {
    private String token;
    private String headerName;
}
