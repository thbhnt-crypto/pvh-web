package vn.edu.thptphanvanhon.backend.modules.content.repository;
import org.springframework.data.jpa.repository.*;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentPost;
import java.util.*;
public interface ContentPostRepository extends JpaRepository<ContentPost,Long>,JpaSpecificationExecutor<ContentPost> {
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) @Query("select p from ContentPost p where p.id=:id")
    Optional<ContentPost> findForUpdate(Long id);
    @Query(value="select * from content_posts where status='SCHEDULED' and scheduled_at<=CURRENT_TIMESTAMP order by scheduled_at limit 50 for update skip locked",nativeQuery=true)
    List<ContentPost> lockDuePosts();
    List<ContentPost> findByImageFileId(UUID fileId);
}
