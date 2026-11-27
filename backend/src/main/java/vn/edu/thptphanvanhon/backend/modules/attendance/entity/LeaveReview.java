package vn.edu.thptphanvanhon.backend.modules.attendance.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity @Table(name="leave_reviews") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class LeaveReview {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    private Long leaveRequestId;
    private Long reviewerId;
    @Column(length=16) private String status;
    @Column(length=2000) private String notes;
    @Builder.Default private Instant reviewedAt=Instant.now();
}
