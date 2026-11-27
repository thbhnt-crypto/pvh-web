package vn.edu.thptphanvanhon.backend.modules.organization;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.organization.dto.CreateDepartmentRequest;
import vn.edu.thptphanvanhon.backend.modules.organization.dto.DepartmentDto;
import vn.edu.thptphanvanhon.backend.modules.organization.dto.UpdateDepartmentMembersRequest;
import vn.edu.thptphanvanhon.backend.modules.organization.entity.Department;
import vn.edu.thptphanvanhon.backend.modules.organization.entity.DepartmentMember;
import vn.edu.thptphanvanhon.backend.modules.organization.repository.DepartmentMemberRepository;
import vn.edu.thptphanvanhon.backend.modules.organization.repository.DepartmentRepository;
import vn.edu.thptphanvanhon.backend.modules.organization.service.DepartmentService;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DepartmentServiceTest {

    @Mock
    private DepartmentRepository departmentRepository;
    @Mock
    private DepartmentMemberRepository departmentMemberRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private AuditService auditService;
    @Mock
    private OutboxService outboxService;

    @InjectMocks
    private DepartmentService departmentService;

    @Test
    @DisplayName("TC-M02-14: Create department validates uniqueness and dispatches audit + outbox")
    void testCreateDepartment() {
        CreateDepartmentRequest req = CreateDepartmentRequest.builder()
                .id("TO_TOAN_TIN")
                .code("TTIN")
                .name("Tổ Toán - Tin Học")
                .type("ACADEMIC")
                .description("Tổ chuyên môn Toán và Tin")
                .build();

        when(departmentRepository.existsById("TO_TOAN_TIN")).thenReturn(false);
        when(departmentRepository.existsByCode("TTIN")).thenReturn(false);

        Department saved = Department.builder()
                .id("TO_TOAN_TIN")
                .code("TTIN")
                .name("Tổ Toán - Tin Học")
                .type("ACADEMIC")
                .build();
        when(departmentRepository.save(any(Department.class))).thenReturn(saved);

        UserPrincipal actor = UserPrincipal.builder().id(1L).username("admin").build();
        DepartmentDto result = departmentService.createDepartment(req, actor);

        assertNotNull(result);
        assertEquals("TO_TOAN_TIN", result.getId());
        verify(auditService).record(eq("1"), eq("ADMIN"), eq("DEPARTMENT_CREATE"), eq("DEPARTMENT"), eq("TO_TOAN_TIN"), any(), any(), any(), eq("SUCCESS"));
        verify(outboxService).publishEvent(eq("DEPARTMENT_CREATED"), eq("DEPARTMENT"), eq("TO_TOAN_TIN"), anyString());
    }

    @Test
    @DisplayName("TC-M02-14: Update department members enforces head consistency and transactional replacement")
    void testUpdateDepartmentMembers() {
        Department dept = Department.builder().id("TO_VAN").code("TVAN").name("Tổ Văn").build();
        when(departmentRepository.findById("TO_VAN")).thenReturn(Optional.of(dept));

        User user1 = User.builder().id(101L).fullName("Giao Vien 1").build();
        User user2 = User.builder().id(102L).fullName("Giao Vien 2").build();
        when(userRepository.findAllById(Set.of(101L, 102L))).thenReturn(List.of(user1, user2));

        UpdateDepartmentMembersRequest req = new UpdateDepartmentMembersRequest(List.of(
                new UpdateDepartmentMembersRequest.MemberItem(101L, "HEAD"),
                new UpdateDepartmentMembersRequest.MemberItem(102L, "MEMBER")
        ));
        UserPrincipal actor = UserPrincipal.builder().id(1L).username("admin").build();

        departmentService.updateDepartmentMembers("TO_VAN", req, actor);

        assertEquals(101L, dept.getLeaderId(), "LeaderId of department must synchronize with HEAD member");
        verify(departmentMemberRepository).deleteByIdDepartmentId("TO_VAN");
        verify(departmentMemberRepository, times(2)).save(any(DepartmentMember.class));
    }

    @Test
    @DisplayName("TC-M02-14: Rejects multiple HEAD members in a department")
    void testRejectMultipleHeads() {
        Department dept = Department.builder().id("BGH").code("BGH").name("BGH").build();
        when(departmentRepository.findById("BGH")).thenReturn(Optional.of(dept));

        UpdateDepartmentMembersRequest req = new UpdateDepartmentMembersRequest(List.of(
                new UpdateDepartmentMembersRequest.MemberItem(1L, "HEAD"),
                new UpdateDepartmentMembersRequest.MemberItem(2L, "HEAD")
        ));
        UserPrincipal actor = UserPrincipal.builder().id(1L).username("admin").build();

        AppException ex = assertThrows(AppException.class, () ->
                departmentService.updateDepartmentMembers("BGH", req, actor)
        );
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertTrue(ex.getMessage().contains("tối đa 01 Trưởng phòng"));
    }

    @Test
    void removingHeadClearsLeaderInsteadOfKeepingRemovedMember() {
        Department dept = Department.builder().id("TO_VAN").leaderId(101L).build();
        when(departmentRepository.findById("TO_VAN")).thenReturn(Optional.of(dept));
        departmentService.updateDepartmentMembers("TO_VAN", new UpdateDepartmentMembersRequest(List.of()),
                UserPrincipal.builder().id(1L).build());
        assertNull(dept.getLeaderId());
        verify(departmentRepository).save(dept);
    }
}
