package vn.edu.thptphanvanhon.backend.core.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.List;

@Repository
public interface AuditLogRepository extends JpaRepository<AuditLog, Long>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<AuditLog> {

    Page<AuditLog> findByResourceTypeAndResourceId(String resourceType, String resourceId, Pageable pageable);

    Page<AuditLog> findByActorId(String actorId, Pageable pageable);
    Page<AuditLog> findByActorRole(String actorRole, Pageable pageable);

    List<AuditLog> findByOccurredAtBetween(OffsetDateTime start, OffsetDateTime end);
}
