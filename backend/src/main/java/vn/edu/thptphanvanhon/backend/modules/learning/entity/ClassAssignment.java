package vn.edu.thptphanvanhon.backend.modules.learning.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.*;
@Entity @Table(name="class_assignments") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class ClassAssignment {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 private Long classId; private Long termId; private String subjectId; private Long teacherId;
 private String title; @Column(columnDefinition="TEXT") private String instructions;
 private Instant dueAt; private UUID fileId; private boolean cancelled;
 @Builder.Default private Instant createdAt=Instant.now(); @Version private long version;
 @ElementCollection @CollectionTable(name="assignment_students",joinColumns=@JoinColumn(name="assignment_id")) @Column(name="student_id") @Builder.Default private Set<Long> students=new HashSet<>();
}
