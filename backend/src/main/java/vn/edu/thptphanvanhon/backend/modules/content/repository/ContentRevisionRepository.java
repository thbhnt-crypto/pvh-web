package vn.edu.thptphanvanhon.backend.modules.content.repository;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentRevision;
import java.util.List;
public interface ContentRevisionRepository extends JpaRepository<ContentRevision,Long> { List<ContentRevision> findByPostIdOrderByRevisionDesc(Long id); }
