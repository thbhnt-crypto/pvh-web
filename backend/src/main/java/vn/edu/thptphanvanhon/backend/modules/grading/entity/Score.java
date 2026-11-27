package vn.edu.thptphanvanhon.backend.modules.grading.entity;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.Student;
@Entity @Table(name="scores") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class Score {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="assessment_id",nullable=false) private Assessment assessment;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="student_id",nullable=false) private Student student;
    @Column(nullable=false,precision=3,scale=1) private BigDecimal value;
    @Version private long version;
}
