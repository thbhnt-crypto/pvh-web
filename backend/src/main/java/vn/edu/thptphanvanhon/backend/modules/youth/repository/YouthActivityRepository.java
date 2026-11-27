package vn.edu.thptphanvanhon.backend.modules.youth.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.YouthActivity;
import java.util.*;
public interface YouthActivityRepository extends JpaRepository<YouthActivity,Long>,JpaSpecificationExecutor<YouthActivity> { @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) @Query("select a from YouthActivity a where a.id=:id") Optional<YouthActivity> findForUpdate(Long id); }
