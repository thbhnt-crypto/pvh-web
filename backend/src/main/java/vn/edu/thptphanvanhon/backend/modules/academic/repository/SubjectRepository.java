package vn.edu.thptphanvanhon.backend.modules.academic.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Subject;

@Repository
public interface SubjectRepository extends JpaRepository<Subject, String> {
}
