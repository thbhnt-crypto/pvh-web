package vn.edu.thptphanvanhon.backend.modules.academic.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.TeachingAssignment;

import java.util.List;

@Repository
public interface TeachingAssignmentRepository extends JpaRepository<TeachingAssignment, Long> {

    List<TeachingAssignment> findByAcademicYearId(Long academicYearId);

    List<TeachingAssignment> findByTeacherId(Long teacherId);

    List<TeachingAssignment> findByClassEntityId(Long classId);

    boolean existsByAcademicYearIdAndTermIdAndClassEntityIdAndSubjectId(Long academicYearId, Long termId, Long classId, String subjectId);
}
