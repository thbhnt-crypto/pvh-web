package vn.edu.thptphanvanhon.backend.modules.content.entity;
import jakarta.persistence.*;
import lombok.*;
@Entity @Table(name="content_categories") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class ContentCategory {
    @Id @Column(length=32) private String id;
    @Column(nullable=false,length=128) private String name;
    @Builder.Default private boolean active=true;
}
