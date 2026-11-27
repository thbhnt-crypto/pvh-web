package vn.edu.thptphanvanhon.backend.modules.grading.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import vn.edu.thptphanvanhon.backend.modules.academic.entity.*;
@Entity @Table(name="assessments") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class Assessment {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="term_id",nullable=false) private Term term;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="class_id",nullable=false) private ClassEntity schoolClass;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="subject_id",nullable=false) private Subject subject;
    @Column(nullable=false,length=128) private String title;
    @Column(nullable=false,length=16) private String assessmentType;
    @Column(name="is_published",nullable=false) private boolean published;
    @Version private long version;
    @Builder.Default private Instant updatedAt=Instant.now();
}
