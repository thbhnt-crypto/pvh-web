package vn.edu.thptphanvanhon.backend.modules.attendance.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
import java.util.*;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.ClassEntity;

@Entity @Table(name="attendance_sessions") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class AttendanceSession {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="class_id",nullable=false) private ClassEntity schoolClass;
    @Column(nullable=false) private LocalDate sessionDate;
    @Column(nullable=false) private String sessionType;
    @Column(name="is_locked",nullable=false) private boolean locked;
    @Version private long version;
    @Builder.Default private Instant updatedAt=Instant.now();
    @OneToMany(mappedBy="session",cascade=CascadeType.ALL) @Builder.Default private List<AttendanceRecord> records=new ArrayList<>();
}
