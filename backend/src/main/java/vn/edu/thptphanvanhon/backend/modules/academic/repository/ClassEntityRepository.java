package vn.edu.thptphanvanhon.backend.modules.academic.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.ClassEntity;

import java.util.List;
import java.util.Optional;

@Repository
public interface ClassEntityRepository extends JpaRepository<ClassEntity, Long> {

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from ClassEntity c where c.id = :id")
    Optional<ClassEntity> findForUpdate(@Param("id") Long id);

    List<ClassEntity> findByHomeroomTeacherId(Long teacherId);

    List<ClassEntity> findByAcademicYearId(Long academicYearId);

    Optional<ClassEntity> findByAcademicYearIdAndName(Long academicYearId, String name);

    boolean existsByAcademicYearIdAndName(Long academicYearId, String name);

    @Query("SELECT c FROM ClassEntity c WHERE " +
           "(:academicYearId IS NULL OR c.academicYear.id = :academicYearId) AND " +
           "(:gradeLevel IS NULL OR c.gradeLevel = :gradeLevel) AND " +
           "(:query IS NULL OR :query = '' OR LOWER(c.name) LIKE LOWER(CONCAT('%', :query, '%')))")
    Page<ClassEntity> searchClasses(@Param("academicYearId") Long academicYearId,
                                    @Param("gradeLevel") Integer gradeLevel,
                                    @Param("query") String query,
                                    Pageable pageable);
}
