package vn.edu.thptphanvanhon.backend.modules.youth.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
import java.util.*;
@Entity @Table(name="youth_emulation_logs") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class EmulationLog { @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id; private Long classId; private LocalDate weekStart; private int points; @Column(length=2000) private String reason; private Long actorId; private UUID requestId; @Builder.Default private Instant createdAt=Instant.now(); }
