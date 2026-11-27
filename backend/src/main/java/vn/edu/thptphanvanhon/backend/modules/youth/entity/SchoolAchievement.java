package vn.edu.thptphanvanhon.backend.modules.youth.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
import java.util.*;
@Entity @Table(name="school_achievements") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class SchoolAchievement { @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id; private String title; @Column(length=4000) private String description; private LocalDate awardedOn; private Long authorId; private boolean withdrawn; @Version private long version; }
