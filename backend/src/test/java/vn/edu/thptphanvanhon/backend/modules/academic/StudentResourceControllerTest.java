package vn.edu.thptphanvanhon.backend.modules.academic;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.error.GlobalExceptionHandler;
import vn.edu.thptphanvanhon.backend.core.security.ScopedAuthorizationService;
import vn.edu.thptphanvanhon.backend.modules.academic.controller.StudentResourceController;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class StudentResourceControllerTest {

    private MockMvc mockMvc;

    @Mock
    private ScopedAuthorizationService scopedAuthorizationService;
    @Mock private vn.edu.thptphanvanhon.backend.modules.grading.service.GradeService grades;

    @InjectMocks
    private StudentResourceController studentResourceController;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(studentResourceController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("TC-M02-12: Technical Admin blocked with HTTP 403 when attempting to read student grades")
    void testAdminBlockedFromStudentGrades() throws Exception {
        doThrow(new AppException(HttpStatus.FORBIDDEN, "FORBIDDEN_STUDENT_RECORD",
                "Phân quyền quản trị kỹ thuật không bao gồm quyền truy cập dữ liệu học tập cá nhân."))
                .when(scopedAuthorizationService).assertCanAccessStudentRecord(any(), eq(12L));

        mockMvc.perform(get("/api/v1/students/12/grades").param("termId","1"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("FORBIDDEN_STUDENT_RECORD"))
                .andExpect(jsonPath("$.detail").value("Phân quyền quản trị kỹ thuật không bao gồm quyền truy cập dữ liệu học tập cá nhân."));
    }

    @Test
    @DisplayName("TC-M02-12: Permitted user receives 200 OK with grades structure")
    void testPermittedUserReceivesGrades() throws Exception {
        doNothing().when(scopedAuthorizationService).assertCanAccessStudentRecord(any(), eq(12L));
        var principal=vn.edu.thptphanvanhon.backend.core.security.UserPrincipal.builder().id(2L).build();
        var auth=new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(principal,null,java.util.List.of());
        org.mockito.Mockito.when(grades.studentGrades(12L,1L,principal)).thenReturn(new vn.edu.thptphanvanhon.backend.modules.grading.dto.GradeDtos.StudentGrades(12L,1L,"demo",java.util.List.of()));

        mockMvc.perform(get("/api/v1/students/12/grades").param("termId","1").principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.studentId").value(12));
    }
}
