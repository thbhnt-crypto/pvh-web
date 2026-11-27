package vn.edu.thptphanvanhon.backend.modules.youth.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
import java.util.*;
@Entity @Table(name="honor_periods") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class HonorPeriod { @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id; private Long academicYearId; private String title; private String awardTitle; @Builder.Default private String status="DRAFT"; private Long authorId; private Long reviewerId; @Column(length=2000) private String reviewNotes; private Instant publishedAt; @Version private long version; }
