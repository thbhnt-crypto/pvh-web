package vn.edu.thptphanvanhon.backend.modules.learning.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
@Entity @Table(name="teacher_comments") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class TeacherComment {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 private Long studentId; private Long classId; private Long termId; private Long authorId; private String category;
 @Column(length=4000) private String content; private boolean visibleToStudent;
 @Builder.Default private Instant updatedAt=Instant.now(); @Version private long version;
}
