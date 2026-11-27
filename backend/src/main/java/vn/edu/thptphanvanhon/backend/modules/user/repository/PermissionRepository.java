package vn.edu.thptphanvanhon.backend.modules.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.Permission;

@Repository
public interface PermissionRepository extends JpaRepository<Permission, String> {
}
