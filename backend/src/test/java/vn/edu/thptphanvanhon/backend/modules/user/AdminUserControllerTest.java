package vn.edu.thptphanvanhon.backend.modules.user;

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
import vn.edu.thptphanvanhon.backend.core.common.ApiResponse;
import vn.edu.thptphanvanhon.backend.core.common.PageMeta;
import vn.edu.thptphanvanhon.backend.core.error.GlobalExceptionHandler;
import vn.edu.thptphanvanhon.backend.modules.user.controller.AdminUserController;
import vn.edu.thptphanvanhon.backend.modules.user.dto.*;
import vn.edu.thptphanvanhon.backend.modules.user.service.UserService;

import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class AdminUserControllerTest {

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    private UserService userService;

    @InjectMocks
    private AdminUserController adminUserController;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(adminUserController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/admin/users returns paginated list with meta")
    void testListUsersEndpoint() throws Exception {
        UserDto userDto = UserDto.builder().id(1L).username("admin").fullName("Admin").build();
        ApiResponse<List<UserDto>> response = ApiResponse.ok(
                List.of(userDto),
                PageMeta.builder().page(1).size(20).totalElements(1).totalPages(1).build()
        );

        when(userService.listUsers(anyInt(), anyInt(), anyString(), anyString(), anyString()))
                .thenReturn(response);

        mockMvc.perform(get("/api/v1/admin/users?page=1&size=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].username").value("admin"))
                .andExpect(jsonPath("$.meta.page").value(1));
    }

    @Test
    @DisplayName("POST /api/v1/admin/users returns 201 Created")
    void testCreateUserEndpoint() throws Exception {
        CreateUserRequest req = CreateUserRequest.builder()
                .username("new_teacher")
                .email("teacher@school.edu.vn")
                .fullName("Nguyen Van T")
                .password("Password@123")
                .grants(List.of())
                .build();

        UserDto created = UserDto.builder().id(2L).username("new_teacher").build();
        when(userService.createUser(any(), any())).thenReturn(created);

        mockMvc.perform(post("/api/v1/admin/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.username").value("new_teacher"));
    }

    @Test
    @DisplayName("DELETE /api/v1/admin/users/{id} returns 204 No Content")
    void testDeleteUserEndpoint() throws Exception {
        mockMvc.perform(delete("/api/v1/admin/users/5"))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("POST /api/v1/admin/users/{id}/reset-password returns 204 No Content")
    void testAdminResetPasswordEndpoint() throws Exception {
        AdminResetPasswordRequest req = new AdminResetPasswordRequest("TempPassword@123");

        mockMvc.perform(post("/api/v1/admin/users/5/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isNoContent());
    }
}
