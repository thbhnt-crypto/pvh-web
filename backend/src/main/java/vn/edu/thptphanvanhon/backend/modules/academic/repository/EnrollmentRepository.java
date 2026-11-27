package vn.edu.thptphanvanhon.backend.modules.academic.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Enrollment;

import java.util.List;
import java.util.Optional;

@Repository
public interface EnrollmentRepository extends JpaRepository<Enrollment, Long> {

    Optional<Enrollment> findByStudentIdAndAcademicYearId(Long studentId, Long academicYearId);

    List<Enrollment> findByClassEntityId(Long classId);

    List<Enrollment> findByStudentId(Long studentId);

    long countByClassEntityIdAndStatus(Long classId, String status);
}
