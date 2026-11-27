package vn.edu.thptphanvanhon.backend.modules.academic.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.AcademicYear;

import java.util.Optional;

@Repository
public interface AcademicYearRepository extends JpaRepository<AcademicYear, Long> {

    Optional<AcademicYear> findByIsCurrentTrue();

    Optional<AcademicYear> findByName(String name);

    boolean existsByName(String name);

    @Modifying
    @Query("UPDATE AcademicYear y SET y.isCurrent = false WHERE y.id <> :id")
    void deactivateOtherYears(@Param("id") Long id);
}
