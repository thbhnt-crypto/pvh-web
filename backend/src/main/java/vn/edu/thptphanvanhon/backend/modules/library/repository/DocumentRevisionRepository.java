package vn.edu.thptphanvanhon.backend.modules.library.repository;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.thptphanvanhon.backend.modules.library.entity.DocumentRevision;
import java.util.List;
public interface DocumentRevisionRepository extends JpaRepository<DocumentRevision,Long> { List<DocumentRevision> findByDocumentIdOrderByRevisionDesc(Long id); }
