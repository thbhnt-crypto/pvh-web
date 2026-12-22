package vn.edu.thptphanvanhon.backend.modules.content.repository;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import vn.edu.thptphanvanhon.backend.modules.content.entity.ContentPost;
import java.time.Instant;
import java.util.*;
public interface ContentPostRepository extends JpaRepository<ContentPost,Long>,JpaSpecificationExecutor<ContentPost> {
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE) @Query("select p from ContentPost p where p.id=:id")
    Optional<ContentPost> findForUpdate(Long id);
    @Query(value="select * from content_posts where status='SCHEDULED' and scheduled_at<=CURRENT_TIMESTAMP order by scheduled_at limit 50 for update skip locked",nativeQuery=true)
    List<ContentPost> lockDuePosts();
    List<ContentPost> findByImageFileId(UUID fileId);
    @Query("select p from ContentPost p join fetch p.category c where p.status='PUBLISHED' and p.approvedRevision=p.revision and p.publishedAt is not null and p.publishedAt<=:now and c.active=true order by p.publishedAt desc, p.id desc")
    List<ContentPost> findAllPublicVisible(@Param("now") Instant now);
    @Query("select p from ContentPost p join fetch p.category c where p.id=:id")
    Optional<ContentPost> findByIdWithCategory(@Param("id") Long id);
    @Query("select max(p.updatedAt) from ContentPost p")
    Instant findLatestUpdatedAt();
    boolean existsBySlug(String slug);
    boolean existsBySlugAndIdNot(String slug, Long id);
}
