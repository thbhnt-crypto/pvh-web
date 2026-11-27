package vn.edu.thptphanvanhon.backend.modules.learning.entity;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import lombok.*;
import java.util.List;
@Entity @Table(name="game_questions") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class GameQuestion {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 private Long roomId; private int position; @Column(length=4000) private String question;
 @JdbcTypeCode(SqlTypes.JSON) @Column(columnDefinition="JSONB") private List<String> options;
 private int correctIndex; @Column(length=4000) private String explanation;
}
