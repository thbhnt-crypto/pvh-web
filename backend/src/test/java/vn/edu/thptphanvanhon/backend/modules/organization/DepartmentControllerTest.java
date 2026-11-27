package vn.edu.thptphanvanhon.backend.modules.organization;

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
import vn.edu.thptphanvanhon.backend.modules.organization.controller.DepartmentController;
import vn.edu.thptphanvanhon.backend.modules.organization.dto.*;
import vn.edu.thptphanvanhon.backend.modules.organization.service.DepartmentService;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class DepartmentControllerTest {

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    private DepartmentService departmentService;

    @InjectMocks
    private DepartmentController departmentController;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(departmentController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/departments returns list of departments")
    void testListDepartmentsEndpoint() throws Exception {
        DepartmentDto dept = DepartmentDto.builder().id("BGH").code("BGH").name("Ban Giam Hieu").build();
        when(departmentService.listDepartments()).thenReturn(List.of(dept));

        mockMvc.perform(get("/api/v1/departments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].id").value("BGH"));
    }

    @Test
    @DisplayName("POST /api/v1/departments returns 201 Created")
    void testCreateDepartmentEndpoint() throws Exception {
        CreateDepartmentRequest req = CreateDepartmentRequest.builder()
                .id("TO_TOAN")
                .code("TTOAN")
                .name("To Toan")
                .type("ACADEMIC")
                .build();

        DepartmentDto created = DepartmentDto.builder().id("TO_TOAN").code("TTOAN").name("To Toan").build();
        when(departmentService.createDepartment(any(), any())).thenReturn(created);

        mockMvc.perform(post("/api/v1/departments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.code").value("TTOAN"));
    }

    @Test
    @DisplayName("PUT /api/v1/departments/{id}/members returns 204 No Content")
    void testUpdateDepartmentMembersEndpoint() throws Exception {
        UpdateDepartmentMembersRequest req = new UpdateDepartmentMembersRequest(List.of(
                new UpdateDepartmentMembersRequest.MemberItem(10L, "HEAD")
        ));

        mockMvc.perform(put("/api/v1/departments/TO_TOAN/members")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isNoContent());
    }
}
