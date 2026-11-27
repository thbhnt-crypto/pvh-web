package vn.edu.thptphanvanhon.backend.modules.learning.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
@Entity @Table(name="game_responses") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class GameResponse {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 private Long roomId; private Long studentId; private int questionIndex; private int answerIndex;
 @Column(name="is_correct") private boolean correct;
 @Builder.Default private Instant answeredAt=Instant.now();
}
