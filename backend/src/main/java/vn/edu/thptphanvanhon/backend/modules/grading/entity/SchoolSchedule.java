package vn.edu.thptphanvanhon.backend.modules.grading.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;
@Entity @Table(name="school_schedules") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class SchoolSchedule {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @Column(nullable=false,length=16) private String kind;
    @Column(nullable=false,length=128) private String title;
    private Long classId;
    @Column(length=32) private String subjectId;
    private Long teacherId;
    private Instant startAt;
    private Instant endAt;
    private Integer periodNumber;
    @Column(length=128) private String location;
    @Column(length=4000) private String notes;
    private UUID fileId;
    @Version private long version;
}
