package vn.edu.thptphanvanhon.backend.modules.administration.repository;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.thptphanvanhon.backend.modules.administration.entity.RequestMessage;
import java.util.List;
public interface RequestMessageRepository extends JpaRepository<RequestMessage,Long> { List<RequestMessage> findByRequestIdOrderByCreatedAtAsc(Long id); }
