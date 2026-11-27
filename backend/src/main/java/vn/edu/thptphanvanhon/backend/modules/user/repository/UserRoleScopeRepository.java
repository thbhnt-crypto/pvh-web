package vn.edu.thptphanvanhon.backend.modules.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.UserRoleScope;

import java.util.List;

@Repository
public interface UserRoleScopeRepository extends JpaRepository<UserRoleScope, Long> {

    List<UserRoleScope> findByUserId(Long userId);

    void deleteByUserId(Long userId);
}
