package vn.edu.thptphanvanhon.backend.modules.learning.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.*;
@Entity @Table(name="game_rooms") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class GameRoom {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 private String pin; private Long hostId; private Long classId; private Long termId; private String subjectId;
 @Builder.Default private String status="WAITING"; @Builder.Default private int currentIndex=-1;
 private int secondsPerQuestion; private Instant closesAt; @Builder.Default private Instant createdAt=Instant.now(); @Version private long version;
 @ElementCollection @CollectionTable(name="game_participants",joinColumns=@JoinColumn(name="room_id")) @Column(name="student_id") @Builder.Default private Set<Long> participants=new HashSet<>();
}
