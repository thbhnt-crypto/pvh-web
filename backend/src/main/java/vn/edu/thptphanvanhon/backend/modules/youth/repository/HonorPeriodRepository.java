package vn.edu.thptphanvanhon.backend.modules.youth.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.HonorPeriod;
import java.util.*;
public interface HonorPeriodRepository extends JpaRepository<HonorPeriod,Long>,JpaSpecificationExecutor<HonorPeriod> { @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) @Query("select p from HonorPeriod p where p.id=:id") Optional<HonorPeriod> findForUpdate(Long id); }
