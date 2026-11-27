package vn.edu.thptphanvanhon.backend.modules.youth.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.youth.entity.YouthMember;
import java.util.*;
public interface YouthMemberRepository extends JpaRepository<YouthMember,Long>,JpaSpecificationExecutor<YouthMember> { boolean existsByCardCodeIgnoreCase(String code); List<YouthMember> findByBranchId(Long id); }
