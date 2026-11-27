package vn.edu.thptphanvanhon.backend.modules.content.entity;
import jakarta.persistence.*;
import lombok.*;
import java.util.UUID;
@Entity @Table(name="content_gallery") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class GalleryItem {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    private Long postId;
    private UUID fileId;
    @Column(length=512) private String videoUrl;
    @Column(length=500) private String caption;
}
