package vn.edu.thptphanvanhon.backend.modules.user.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.user.entity.GuardianStudentLink;

import java.util.List;
import java.util.Optional;

@Repository
public interface GuardianStudentLinkRepository extends JpaRepository<GuardianStudentLink, Long> {

    List<GuardianStudentLink> findByGuardianUserIdAndStatus(Long userId, String status);

    List<GuardianStudentLink> findByStatus(String status);

    boolean existsByGuardianUserIdAndStudentIdAndStatus(Long userId, Long studentId, String status);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select l from GuardianStudentLink l where l.id = :id")
    Optional<GuardianStudentLink> findForUpdate(@org.springframework.data.repository.query.Param("id") Long id);

    List<GuardianStudentLink> findByGuardianId(Long guardianId);

    List<GuardianStudentLink> findByStudentId(Long studentId);

    Optional<GuardianStudentLink> findByGuardianIdAndStudentId(Long guardianId, Long studentId);
}
