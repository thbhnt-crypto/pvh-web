package vn.edu.thptphanvanhon.backend.modules.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.edu.thptphanvanhon.backend.core.error.GlobalExceptionHandler;
import vn.edu.thptphanvanhon.backend.modules.auth.controller.AuthController;
import vn.edu.thptphanvanhon.backend.modules.auth.dto.*;
import vn.edu.thptphanvanhon.backend.modules.auth.service.AuthService;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class AuthControllerTest {

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    private AuthService authService;

    @InjectMocks
    private AuthController authController;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(authController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/auth/csrf returns token and header name")
    void testGetCsrfToken() throws Exception {
        mockMvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.headerName").value("X-XSRF-TOKEN"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/login returns 200 with principal envelope")
    void testLoginEndpoint() throws Exception {
        LoginRequest req = new LoginRequest("gv_chunhiem", "Password@123");
        AuthPrincipalDto principal = AuthPrincipalDto.builder()
                .id(1L)
                .username("gv_chunhiem")
                .email("gvcn@test.vn")
                .fullName("Nguyen Van A")
                .status("ACTIVE")
                .mustChangePassword(false)
                .grants(List.of())
                .permissions(List.of())
                .build();

        when(authService.login(any(), any(), any())).thenReturn(principal);

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.username").value("gv_chunhiem"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/logout returns 204 No Content")
    void testLogoutEndpoint() throws Exception {
        mockMvc.perform(post("/api/v1/auth/logout"))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("POST /api/v1/auth/register returns 202 Accepted")
    void testRegisterEndpoint() throws Exception {
        RegisterRequest req = new RegisterRequest("guardian_new", "guardian@test.vn", "Tran Thi B", "Password@123");

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    @DisplayName("POST /api/v1/auth/verify-email returns 204 No Content")
    void testVerifyEmailEndpoint() throws Exception {
        VerifyEmailRequest req = new VerifyEmailRequest("valid-token-string");

        mockMvc.perform(post("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("POST /api/v1/auth/reset-password-request returns 204 No Content")
    void testResetPasswordRequestEndpoint() throws Exception {
        ResetPasswordRequest req = new ResetPasswordRequest("user@test.vn");

        mockMvc.perform(post("/api/v1/auth/reset-password-request")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isNoContent());
    }
}
