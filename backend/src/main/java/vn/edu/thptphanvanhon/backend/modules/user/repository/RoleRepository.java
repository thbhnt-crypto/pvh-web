package vn.edu.thptphanvanhon.backend.modules.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.Role;

@Repository
public interface RoleRepository extends JpaRepository<Role, String> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select r from Role r where r.id = 'admin'")
    java.util.Optional<Role> lockForAdministration();
}
