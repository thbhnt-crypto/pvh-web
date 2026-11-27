package vn.edu.thptphanvanhon.backend.modules.attendance.entity;
import jakarta.persistence.*;
import lombok.*;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Student;

@Entity @Table(name="attendance_records") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class AttendanceRecord {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="session_id",nullable=false) private AttendanceSession session;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="student_id",nullable=false) private Student student;
    @Column(length=32) private String status;
    @Column(length=2000) private String reason;
    @Version private long version;
}
