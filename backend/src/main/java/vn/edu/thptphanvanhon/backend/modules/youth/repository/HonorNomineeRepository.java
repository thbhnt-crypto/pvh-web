package vn.edu.thptphanvanhon.backend.modules.youth.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.HonorNominee;
import java.util.*;
public interface HonorNomineeRepository extends JpaRepository<HonorNominee,Long>,JpaSpecificationExecutor<HonorNominee> { List<HonorNominee> findByPeriodIdOrderByRankAsc(Long id); void deleteByPeriodId(Long id); }
