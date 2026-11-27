package vn.edu.thptphanvanhon.backend.modules.youth.entity;
import jakarta.persistence.*;
import lombok.*;
import java.time.*;
import java.util.*;
@Entity @Table(name="honor_nominees") @Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class HonorNominee { @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id; private Long periodId; private Long studentId; @Column(length=2000) private String reason; private int rank; }
