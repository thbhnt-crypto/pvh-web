package vn.edu.thptphanvanhon.backend.modules.content.repository;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentApprovalAction;
import java.util.List;
public interface ContentApprovalRepository extends JpaRepository<ContentApprovalAction,Long> { List<ContentApprovalAction> findByPostIdOrderByCreatedAtDesc(Long id); }
