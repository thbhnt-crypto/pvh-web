package vn.edu.thptphanvanhon.backend.modules.library.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.library.entity.Document;
import java.util.*;
public interface DocumentRepository extends JpaRepository<Document,Long>,JpaSpecificationExecutor<Document> {
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) @Query("select d from Document d where d.id=:id") Optional<Document> findForUpdate(Long id);
    List<Document> findByFileId(UUID fileId);
}
