package vn.edu.thptphanvanhon.backend.modules.academic.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Term;

import java.util.List;
import java.util.Optional;

@Repository
public interface TermRepository extends JpaRepository<Term, Long> {

    List<Term> findByAcademicYearIdOrderByTermNumberAsc(Long academicYearId);

    Optional<Term> findByIsCurrentTrue();

    @Modifying
    @Query("UPDATE Term t SET t.isCurrent = false WHERE t.id <> :id")
    void deactivateOtherTerms(@Param("id") Long id);
}
