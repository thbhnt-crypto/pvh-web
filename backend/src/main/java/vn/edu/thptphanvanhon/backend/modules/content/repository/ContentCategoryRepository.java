package vn.edu.thptphanvanhon.backend.modules.content.repository;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentCategory;
public interface ContentCategoryRepository extends JpaRepository<ContentCategory,String> {}
