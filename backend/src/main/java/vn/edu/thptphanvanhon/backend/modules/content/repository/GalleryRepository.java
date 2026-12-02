package vn.edu.thptphanvanhon.backend.modules.content.repository;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.edu.thptphanvanhon.backend.modules.content.entity.GalleryItem;
import java.util.*;
public interface GalleryRepository extends JpaRepository<GalleryItem,Long> {
    List<GalleryItem> findByPostId(Long postId);
    List<GalleryItem> findByPostIdOrderByIdAsc(Long postId);
    List<GalleryItem> findByPostIdInOrderByIdAsc(Collection<Long> postIds);
    List<GalleryItem> findByFileId(UUID fileId);
}
