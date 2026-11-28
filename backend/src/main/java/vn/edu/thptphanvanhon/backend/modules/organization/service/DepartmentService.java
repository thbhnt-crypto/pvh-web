package vn.edu.thptphanvanhon.backend.modules.organization.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.audit.AuditService;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.outbox.OutboxService;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.organization.dto.*;
import vn.edu.thptphanvanhon.backend.modules.organization.entity.Department;
import vn.edu.thptphanvanhon.backend.modules.organization.entity.DepartmentMember;
import vn.edu.thptphanvanhon.backend.modules.organization.entity.DepartmentMemberId;
import vn.edu.thptphanvanhon.backend.modules.organization.repository.DepartmentMemberRepository;
import vn.edu.thptphanvanhon.backend.modules.organization.repository.DepartmentRepository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import java.time.Instant;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class DepartmentService {

    private final DepartmentRepository departmentRepository;
    private final DepartmentMemberRepository departmentMemberRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final OutboxService outboxService;
    private final JdbcTemplate jdbc;

    @Transactional(readOnly = true)
    public List<DepartmentDto> listDepartments() {
        return departmentRepository.findAll().stream()
                .map(this::toDepartmentDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<DepartmentMemberDto> listDepartmentMembers(String departmentId) {
        if (!departmentRepository.existsById(departmentId)) {
            throw new AppException(HttpStatus.NOT_FOUND, "DEPARTMENT_NOT_FOUND", "Không tìm thấy phòng ban: " + departmentId);
        }

        return departmentMemberRepository.findByIdDepartmentId(departmentId).stream()
                .map(dm -> DepartmentMemberDto.builder()
                        .userId(dm.getUser().getId())
                        .fullName(dm.getUser().getFullName())
                        .roleInDept(dm.getRoleInDept())
                        .build())
                .toList();
    }

    @Transactional
    public DepartmentDto createDepartment(CreateDepartmentRequest request, UserPrincipal actor) {
        String id = request.getId().trim();
        String code = request.getCode().trim().toUpperCase();

        if (departmentRepository.existsById(id)) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_DEPARTMENT_ID", "Mã định danh phòng ban đã tồn tại: " + id);
        }
        if (departmentRepository.existsByCode(code)) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_DEPARTMENT_CODE", "Mã code phòng ban đã tồn tại: " + code);
        }

        if (request.getLeaderId() != null) {
            if (!userRepository.existsById(request.getLeaderId())) {
                throw new AppException(HttpStatus.BAD_REQUEST, "LEADER_NOT_FOUND", "Trưởng phòng ban không tồn tại");
            }
        }

        Department department = Department.builder()
                .id(id)
                .code(code)
                .name(request.getName().trim())
                .type(request.getType().trim().toUpperCase())
                .leaderId(request.getLeaderId())
                .description(request.getDescription())
                .contactEmail(request.getContactEmail())
                .contactPhone(request.getContactPhone())
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        department = departmentRepository.save(department);

        auditService.record(
                actor != null ? String.valueOf(actor.getId()) : "SYSTEM",
                "ADMIN",
                "DEPARTMENT_CREATE",
                "DEPARTMENT",
                department.getId(),
                null,
                null,
                "{\"code\": \"" + department.getCode() + "\"}",
                "SUCCESS"
        );

        outboxService.publishEvent(
                "DEPARTMENT_CREATED",
                "DEPARTMENT",
                department.getId(),
                "{\"departmentId\": \"" + department.getId() + "\"}"
        );

        return toDepartmentDto(department);
    }

    @Transactional
    public DepartmentDto updateDepartment(String id, UpdateDepartmentRequest request, UserPrincipal actor) {
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "DEPARTMENT_NOT_FOUND", "Không tìm thấy phòng ban: " + id));

        String newCode = request.getCode().trim().toUpperCase();
        if (!department.getCode().equalsIgnoreCase(newCode) && departmentRepository.existsByCode(newCode)) {
            throw new AppException(HttpStatus.CONFLICT, "DUPLICATE_DEPARTMENT_CODE", "Mã code phòng ban đã tồn tại: " + newCode);
        }

        if (request.getLeaderId() != null) {
            if (!userRepository.existsById(request.getLeaderId())) {
                throw new AppException(HttpStatus.BAD_REQUEST, "LEADER_NOT_FOUND", "Trưởng phòng ban không tồn tại");
            }
        }

        department.setCode(newCode);
        department.setName(request.getName().trim());
        department.setType(request.getType().trim().toUpperCase());
        department.setLeaderId(request.getLeaderId());
        department.setDescription(request.getDescription());
        department.setContactEmail(request.getContactEmail());
        department.setContactPhone(request.getContactPhone());
        department.setUpdatedAt(Instant.now());
        department = departmentRepository.save(department);

        auditService.record(
                actor != null ? String.valueOf(actor.getId()) : "SYSTEM",
                "ADMIN",
                "DEPARTMENT_UPDATE",
                "DEPARTMENT",
                department.getId(),
                null,
                null,
                "{\"code\": \"" + department.getCode() + "\"}",
                "SUCCESS"
        );

        outboxService.publishEvent(
                "DEPARTMENT_UPDATED",
                "DEPARTMENT",
                department.getId(),
                "{\"departmentId\": \"" + department.getId() + "\"}"
        );

        return toDepartmentDto(department);
    }

    @Transactional
    public void updateDepartmentMembers(String id, UpdateDepartmentMembersRequest request, UserPrincipal actor) {
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "DEPARTMENT_NOT_FOUND", "Không tìm thấy phòng ban: " + id));

        Set<Long> seenUserIds = new HashSet<>();
        Long headUserId = null;

        for (var item : request.getMembers()) {
            if (!seenUserIds.add(item.getUserId())) {
                throw new AppException(HttpStatus.BAD_REQUEST, "DUPLICATE_MEMBER",
                        "Người dùng " + item.getUserId() + " xuất hiện nhiều lần trong danh sách thành viên");
            }
            if ("HEAD".equalsIgnoreCase(item.getRoleInDept())) {
                if (headUserId != null) {
                    throw new AppException(HttpStatus.BAD_REQUEST, "MULTIPLE_HEADS",
                            "Mỗi phòng ban chỉ được có tối đa 01 Trưởng phòng (HEAD)");
                }
                headUserId = item.getUserId();
            }
        }

        // Validate all users exist
        List<User> users = userRepository.findAllById(seenUserIds);
        if (users.size() != seenUserIds.size()) {
            throw new AppException(HttpStatus.BAD_REQUEST, "USER_NOT_FOUND", "Một hoặc nhiều người dùng trong danh sách không tồn tại");
        }
        Map<Long, User> userMap = new HashMap<>();
        users.forEach(u -> userMap.put(u.getId(), u));

        // Atomically replace department members
        departmentMemberRepository.deleteByIdDepartmentId(id);
        departmentMemberRepository.flush();

        for (var item : request.getMembers()) {
            User user = userMap.get(item.getUserId());
            DepartmentMember dm = DepartmentMember.builder()
                    .id(new DepartmentMemberId(id, user.getId()))
                    .department(department)
                    .user(user)
                    .roleInDept(item.getRoleInDept().trim().toUpperCase())
                    .createdAt(Instant.now())
                    .build();
            departmentMemberRepository.save(dm);
        }

        department.setLeaderId(headUserId);
        department.setUpdatedAt(Instant.now());
        departmentRepository.save(department);

        auditService.record(
                actor != null ? String.valueOf(actor.getId()) : "SYSTEM",
                "ADMIN",
                "DEPARTMENT_MEMBERS_UPDATE",
                "DEPARTMENT",
                id,
                null,
                null,
                "{\"memberCount\": " + request.getMembers().size() + "}",
                "SUCCESS"
        );

        outboxService.publishEvent(
                "DEPARTMENT_MEMBERS_UPDATED",
                "DEPARTMENT",
                id,
                "{\"departmentId\": \"" + id + "\", \"memberCount\": " + request.getMembers().size() + "}"
        );
    }

    @Transactional
    public void deleteDepartment(String id, UserPrincipal actor) {
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "DEPARTMENT_NOT_FOUND", "Không tìm thấy phòng ban: " + id));

        Long refs = jdbc.queryForObject("""
                SELECT (SELECT COUNT(*) FROM department_members WHERE department_id = ?)
                     + (SELECT COUNT(*) FROM subjects WHERE department_id = ?)
                     + (SELECT COUNT(*) FROM staff_profiles WHERE department_id = ?)
                     + (SELECT COUNT(*) FROM dept_plans WHERE department_id = ?)
                     + (SELECT COUNT(*) FROM dept_meetings WHERE department_id = ?)
                     + (SELECT COUNT(*) FROM user_role_scopes WHERE scope_type = 'DEPARTMENT' AND scope_id = ?)
                """, Long.class, id, id, id, id, id, id);
        if (refs != null && refs > 0) {
            throw new AppException(HttpStatus.CONFLICT, "DEPARTMENT_IN_USE",
                    "Không thể xóa phòng ban/tổ chuyên môn đang có thành viên hoặc dữ liệu liên kết: " + id);
        }

        departmentRepository.delete(department);
        departmentRepository.flush();

        auditService.record(
                actor != null ? String.valueOf(actor.getId()) : "SYSTEM",
                "ADMIN",
                "DEPARTMENT_DELETE",
                "DEPARTMENT",
                id,
                null,
                null,
                "{\"code\": \"" + department.getCode() + "\"}",
                "SUCCESS"
        );
    }

    private DepartmentDto toDepartmentDto(Department d) {
        return DepartmentDto.builder()
                .id(d.getId())
                .code(d.getCode())
                .name(d.getName())
                .type(d.getType())
                .leaderId(d.getLeaderId())
                .description(d.getDescription())
                .contactEmail(d.getContactEmail())
                .contactPhone(d.getContactPhone())
                .build();
    }
}
