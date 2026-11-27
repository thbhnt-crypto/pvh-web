package vn.edu.thptphanvanhon.backend.modules.youth.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.YouthBranch;
import java.util.*;
public interface YouthBranchRepository extends JpaRepository<YouthBranch,Long>,JpaSpecificationExecutor<YouthBranch> { Optional<YouthBranch> findByClassId(Long classId); }
