package vn.edu.thptphanvanhon.backend.modules.youth.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
import java.util.*;
@Entity @Table(name="youth_activities") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class YouthActivity { @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id; @Builder.Default private Instant updatedAt=Instant.now(); private Long authorId; private String title; @Column(length=8000) private String description; private Instant startsAt; private Instant endsAt; private String location; @Builder.Default private String status="DRAFT"; private Long secretaryReviewer; private Long principalReviewer; @Column(length=2000) private String reviewNotes; @Version private long version; @ElementCollection @CollectionTable(name="youth_activity_branches",joinColumns=@JoinColumn(name="activity_id")) @Column(name="branch_id") @Builder.Default private Set<Long> branches=new HashSet<>(); }

