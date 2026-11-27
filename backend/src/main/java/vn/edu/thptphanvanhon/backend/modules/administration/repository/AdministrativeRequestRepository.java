package vn.edu.thptphanvanhon.backend.modules.administration.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.administration.entity.AdministrativeRequest;
import java.util.*;
public interface AdministrativeRequestRepository extends JpaRepository<AdministrativeRequest,Long>,JpaSpecificationExecutor<AdministrativeRequest> {
    Optional<AdministrativeRequest> findBySecretHash(String hash);
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) @Query("select r from AdministrativeRequest r where r.id=:id") Optional<AdministrativeRequest> findForUpdate(Long id);
    @Query("select r from AdministrativeRequest r join r.attachments f where f=:fileId") List<AdministrativeRequest> findByAttachment(UUID fileId);
}
