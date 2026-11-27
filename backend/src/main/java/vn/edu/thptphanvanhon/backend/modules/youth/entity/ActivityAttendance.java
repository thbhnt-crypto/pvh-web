package vn.edu.thptphanvanhon.backend.modules.youth.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
import java.util.*;
@Entity @Table(name="youth_activity_attendance") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class ActivityAttendance { @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id; private Long activityId; private Long memberId; private Long branchId; private String status; @Column(length=1000) private String notes; private Long actorId; @Builder.Default private Instant updatedAt=Instant.now(); @Version private long version; }
