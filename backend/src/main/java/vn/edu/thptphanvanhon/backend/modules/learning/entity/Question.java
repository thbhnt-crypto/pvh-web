package vn.edu.thptphanvanhon.backend.modules.learning.entity;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import lombok.*;
import java.util.List;
@Entity @Table(name="question_bank") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class Question {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 private Long authorId; private String subjectId; @Column(length=4000) private String question;
 @JdbcTypeCode(SqlTypes.JSON) @Column(columnDefinition="JSONB") private List<String> options;
 private int correctIndex; @Column(length=4000) private String explanation; @Version private long version;
}
