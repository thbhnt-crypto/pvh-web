package vn.edu.thptphanvanhon.backend.modules.grading.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Score;
import java.util.*;
public interface ScoreRepository extends JpaRepository<Score,Long> {
    List<Score> findByAssessmentId(Long id);
    Optional<Score> findByAssessmentIdAndStudentId(Long assessmentId,Long studentId);
    @Query("select s from Score s where s.student.id=:studentId and s.assessment.term.id=:termId order by s.assessment.id")
    List<Score> findStudentTerm(Long studentId,Long termId);
}
