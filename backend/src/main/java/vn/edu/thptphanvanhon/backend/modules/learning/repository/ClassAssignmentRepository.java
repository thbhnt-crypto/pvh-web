package vn.edu.thptphanvanhon.backend.modules.learning.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.learning.entity.ClassAssignment;
import java.util.*;
public interface ClassAssignmentRepository extends JpaRepository<ClassAssignment,Long>,JpaSpecificationExecutor<ClassAssignment> { @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) @Query("select a from ClassAssignment a where a.id=:id") Optional<ClassAssignment> findForUpdate(Long id); List<ClassAssignment> findByFileId(UUID fileId); }
