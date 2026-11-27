package vn.edu.thptphanvanhon.backend.modules.organization.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.organization.entity.DepartmentMember;
import vn.edu.thptphanvanhon.backend.modules.organization.entity.DepartmentMemberId;

import java.util.List;

@Repository
public interface DepartmentMemberRepository extends JpaRepository<DepartmentMember, DepartmentMemberId> {

    List<DepartmentMember> findByIdDepartmentId(String departmentId);
    List<DepartmentMember> findByIdUserId(Long userId);

    void deleteByIdDepartmentId(String departmentId);
}
