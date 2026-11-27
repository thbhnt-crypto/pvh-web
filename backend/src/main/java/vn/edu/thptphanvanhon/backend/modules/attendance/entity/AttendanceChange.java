package vn.edu.thptphanvanhon.backend.modules.attendance.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity @Table(name="attendance_changes") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class AttendanceChange {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    private Long recordId;
    private Long actorId;
    @Column(length=32) private String oldStatus;
    @Column(nullable=false,length=32) private String newStatus;
    @Column(nullable=false,length=2000) private String reason;
    @Builder.Default private Instant changedAt=Instant.now();
}
