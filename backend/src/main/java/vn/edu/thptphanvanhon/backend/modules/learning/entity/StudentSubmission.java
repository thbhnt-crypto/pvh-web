package vn.edu.thptphanvanhon.backend.modules.learning.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.math.BigDecimal;
import java.util.UUID;
@Entity @Table(name="student_submissions") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class StudentSubmission {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 private Long assignmentId; private Long studentId;
 @Column(columnDefinition="TEXT") private String answer; private UUID fileId;
 @Builder.Default private Instant submittedAt=Instant.now();
 @Column(precision=3,scale=1) private BigDecimal grade; @Column(length=4000) private String feedback;
 private Instant gradedAt; private Long graderId; @Version private long version;
}
