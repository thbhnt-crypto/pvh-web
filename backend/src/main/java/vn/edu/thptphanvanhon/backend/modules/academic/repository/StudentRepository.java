package vn.edu.thptphanvanhon.backend.modules.academic.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Student;

import java.util.Optional;

@Repository
public interface StudentRepository extends JpaRepository<Student, Long>, JpaSpecificationExecutor<Student> {

    boolean existsByIdentityNumber(String identityNumber);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Student s where s.id = :id")
    Optional<Student> findForUpdate(@Param("id") Long id);

    Optional<Student> findByStudentCode(String studentCode);

    boolean existsByStudentCode(String studentCode);

    @Query("SELECT DISTINCT s FROM Student s " +
           "LEFT JOIN s.enrollments e " +
           "WHERE (:academicYearId IS NULL OR e.academicYear.id = :academicYearId) " +
           "AND (:classId IS NULL OR e.classEntity.id = :classId) " +
           "AND (:gradeLevel IS NULL OR e.classEntity.gradeLevel = :gradeLevel) " +
           "AND (:status IS NULL OR :status = '' OR e.status = :status) " +
           "AND (:query IS NULL OR :query = '' OR LOWER(s.studentCode) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(s.user.fullName) LIKE LOWER(CONCAT('%', :query, '%')))")
    Page<Student> searchStudents(@Param("academicYearId") Long academicYearId,
                                 @Param("classId") Long classId,
                                 @Param("gradeLevel") Integer gradeLevel,
                                 @Param("status") String status,
                                 @Param("query") String query,
                                 Pageable pageable);
}
