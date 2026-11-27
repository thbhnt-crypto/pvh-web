package vn.edu.thptphanvanhon.backend.modules.grading.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Assessment;

import java.util.List;
import java.util.Optional;

public interface AssessmentRepository extends JpaRepository<Assessment, Long> {
    List<Assessment> findBySchoolClassIdAndTermIdOrderById(Long classId, Long termId);

    List<Assessment> findBySchoolClassIdAndTermIdAndSubjectIdOrderByAssessmentTypeAscOrdinalAscIdAsc(
            Long classId, Long termId, String subjectId);

    @Query("select coalesce(max(a.ordinal), 0) from Assessment a where a.schoolClass.id=:classId and a.term.id=:termId and a.subject.id=:subjectId and a.assessmentType=:assessmentType")
    short findMaxOrdinal(Long classId, Long termId, String subjectId, String assessmentType);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Assessment a where a.id=:id")
    Optional<Assessment> findForUpdate(Long id);
}
