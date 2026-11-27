package vn.edu.thptphanvanhon.backend.modules.grading.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Score;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ScoreRepository extends JpaRepository<Score, Long> {
    List<Score> findByAssessmentId(Long id);

    List<Score> findByAssessmentIdInOrderByAssessmentIdAscAttemptAsc(Collection<Long> assessmentIds);

    Optional<Score> findByAssessmentIdAndStudentIdAndAttempt(Long assessmentId, Long studentId, short attempt);

    @Query("select s from Score s where s.student.id=:studentId and s.assessment.term.id=:termId order by s.assessment.id, s.attempt")
    List<Score> findStudentTerm(Long studentId, Long termId);
}
