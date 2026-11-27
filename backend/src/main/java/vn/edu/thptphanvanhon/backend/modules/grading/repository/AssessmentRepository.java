package vn.edu.thptphanvanhon.backend.modules.grading.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Assessment;
import java.util.*;
public interface AssessmentRepository extends JpaRepository<Assessment,Long> {
    List<Assessment> findBySchoolClassIdAndTermIdOrderById(Long classId,Long termId);
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) @Query("select a from Assessment a where a.id=:id")
    Optional<Assessment> findForUpdate(Long id);
}
