package vn.edu.thptphanvanhon.backend.modules.library.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.library.entity.BorrowingRequest;
import java.util.*;
public interface BorrowingRepository extends JpaRepository<BorrowingRequest,Long>,JpaSpecificationExecutor<BorrowingRequest> {
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) @Query("select b from BorrowingRequest b where b.id=:id") Optional<BorrowingRequest> findForUpdate(Long id);
}
