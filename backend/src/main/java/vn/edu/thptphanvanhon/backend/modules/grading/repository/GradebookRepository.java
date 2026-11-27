package vn.edu.thptphanvanhon.backend.modules.grading.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Gradebook;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.GradebookId;

import java.util.List;
import java.util.Optional;

public interface GradebookRepository extends JpaRepository<Gradebook, GradebookId> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select g from Gradebook g where g.id.classId=:classId and g.id.termId=:termId and g.id.subjectId=:subjectId")
    Optional<Gradebook> findForUpdate(Long classId, Long termId, String subjectId);

    List<Gradebook> findByIdClassIdAndIdTermId(Long classId, Long termId);
}
