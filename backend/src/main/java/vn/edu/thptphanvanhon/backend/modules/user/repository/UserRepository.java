package vn.edu.thptphanvanhon.backend.modules.user.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;

import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

@Repository
public interface UserRepository extends JpaRepository<User, Long>, JpaSpecificationExecutor<User> {

    @Query("select distinct u from User u join u.grants g where u.status = 'ACTIVE' and g.role.id in ('teacher','gv_bomon','gv_chunhiem') order by u.fullName")
    java.util.List<User> findAcademicTeachers();
    @Query("select distinct u from User u join u.grants g where u.status='ACTIVE' and g.scopeType='GLOBAL' and g.scopeId='*' and g.role.id in ('principal','giao_vu','van_phong') order by u.fullName")
    java.util.List<User> findOfficeStaff();

    Optional<User> findByUsername(String username);

    Optional<User> findByEmail(String email);

    @Query("SELECT u FROM User u WHERE LOWER(u.username) = LOWER(:identifier) OR LOWER(u.email) = LOWER(:identifier)")
    Optional<User> findByUsernameOrEmail(@Param("identifier") String identifier);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE LOWER(u.username) = LOWER(:identifier) " +
           "OR LOWER(u.email) = LOWER(:identifier) " +
           "OR EXISTS (SELECT 1 FROM UserLoginAlias a WHERE a.userId = u.id AND LOWER(a.alias) = LOWER(:identifier)) " +
           "OR EXISTS (SELECT 1 FROM Student s WHERE s.id = u.id AND LOWER(s.studentCode) = LOWER(:identifier))")
    Optional<User> findForAuthentication(@Param("identifier") String identifier);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id=:id")
    Optional<User> findForUpdate(@Param("id") Long id);

    boolean existsByUsername(String username);

    boolean existsByEmail(String email);

    @Query("SELECT COUNT(DISTINCT u.id) FROM User u JOIN u.grants g WHERE g.role.id = :roleId AND u.status = :status")
    long countUsersWithRoleAndStatus(@Param("roleId") String roleId, @Param("status") String status);

    @Query("SELECT DISTINCT u FROM User u LEFT JOIN u.grants g " +
           "WHERE (:query IS NULL OR :query = '' OR LOWER(u.username) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(u.fullName) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(u.email) LIKE LOWER(CONCAT('%', :query, '%'))) " +
           "AND (:roleId IS NULL OR :roleId = '' OR g.role.id = :roleId) " +
           "AND (:status IS NULL OR :status = '' OR u.status = :status)")
    Page<User> searchUsers(@Param("query") String query,
                           @Param("roleId") String roleId,
                           @Param("status") String status,
                           Pageable pageable);
}
